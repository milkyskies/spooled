import { basename } from "node:path"
import { Clock, Duration, Effect, FileSystem, Layer, Option, Schema } from "effect"
import { ChildProcessSpawner } from "effect/process"
import { studioBundleId } from "../application/use-case/open-device-page"
import { answerOpenDialog } from "../application/use-case/print-job"
import { findButton, findTab, parseAxTree } from "../domain/models/ax-element"
import { notConfirmed } from "../domain/models/failure"
import {
	findOtherDialogs,
	isLoadingWindow,
	pickMainWindow,
	StudioWindow,
} from "../domain/models/studio-window"
import { AppControls } from "../domain/services/app-controls"
import { CuaDriver, DriverError, TextReader } from "../domain/services/cua-driver"
import { DriverTiming } from "../domain/services/driver-timing"
import { OpenedProjects, projectName } from "../domain/services/opened-project"
import { PrintFiles } from "../domain/services/print-file"
import { clickPoint, findLabelLine, labelKey, TextLine } from "../domain/services/screen-text"
import { linuxBackend, StudioBackend } from "../domain/services/studio-backend"
import { LinuxConfig, PrintsConfig } from "./config"
import { DesktopHelper, helperCall } from "./desktop-helper"
import { downloadPrint } from "./print-download"
import { runProcess } from "./run-process"

// Studio's GTK file chooser for Open Project, titled "Choose one file (3mf):" in Studio 2.9.2.
export const chooserTitle = /^Choose one file/u

export type ChooserWaits = {
	// How long the chooser gets to open after Open Project is clicked.
	readonly chooser: Duration.Duration
	// How long Studio gets to take the file: the chooser closes and the main window takes the project's title, or Studio asks something.
	readonly project: Duration.Duration
}

export const chooserWaits: ChooserWaits = {
	chooser: Duration.seconds(10),
	project: Duration.seconds(30),
}

export { projectName }

const showsProject = (title: string, project: string) =>
	labelKey(title).replace(/^\*/u, "").startsWith(labelKey(project))

const Windows = Schema.Array(StudioWindow)
const Shot = Schema.Struct({ png: Schema.String })
const Lines = Schema.Array(Schema.Struct({ ...TextLine.fields, score: Schema.Number }))
const ignored = Schema.Unknown

const windows = helperCall({ op: "windows" }, Windows)

const elementsOf = (window: StudioWindow) =>
	helperCall({ op: "tree", window_id: window.window_id }, Schema.String).pipe(
		Effect.map(parseAxTree),
	)

const press = (window: StudioWindow, index: number) =>
	helperCall({ op: "press", window_id: window.window_id, index }, ignored)

const readText = (window: StudioWindow) =>
	helperCall({ op: "screenshot", window_id: window.window_id }, Shot).pipe(
		Effect.flatMap(({ png }) => helperCall({ op: "ocr", png }, Lines)),
	)

const poll = <A, E, R>(found: Effect.Effect<Option.Option<A>, E, R>, wait: Duration.Duration) =>
	Effect.gen(function* () {
		const { pollEvery } = yield* DriverTiming
		const attempts = Math.max(1, Math.ceil(Duration.toMillis(wait) / Duration.toMillis(pollEvery)))

		for (let attempt = 0; attempt < attempts; attempt++) {
			const value = yield* found

			if (Option.isSome(value)) return value

			yield* Effect.sleep(pollEvery)
		}

		return yield* found
	})

const onScreen = (shown: ReadonlyArray<StudioWindow>, pattern: RegExp) =>
	Option.fromNullishOr(shown.find((window) => window.is_on_screen && pattern.test(window.title)))

const findChooser = windows.pipe(Effect.map((shown) => onScreen(shown, chooserTitle)))

// The chooser's Cancel, or Escape, which a GTK dialog takes the same way.
const closeChooser = (chooser: StudioWindow) =>
	Effect.gen(function* () {
		const cancel = findButton(yield* elementsOf(chooser), "Cancel").pipe(
			Option.flatMap((button) => button.index),
		)

		if (Option.isSome(cancel)) return yield* press(chooser, cancel.value)

		yield* helperCall({ op: "key", keys: ["escape"], window_id: chooser.window_id }, ignored)
	}).pipe(Effect.ignore)

const failClosing = (chooser: StudioWindow, reason: string) =>
	closeChooser(chooser).pipe(Effect.andThen(Effect.fail(notConfirmed(reason))))

const describeWindow = (window: StudioWindow) =>
	`${window.title}#${window.window_id} ${window.is_on_screen ? "on" : "off"}`

// Studio asks about the project it replaces as soon as Open Project is clicked, before the chooser opens, so the wait for the chooser also looks for any other titled window and answers it. After an answer the chooser gets a fresh wait. A dialog the driver cannot answer fails the command with its text.
const waitForChooser = (main: StudioWindow, wait: Duration.Duration) =>
	Effect.gen(function* () {
		const { pollEvery } = yield* DriverTiming
		const driver = yield* CuaDriver
		const pid = yield* driver.findRunningApp(studioBundleId)
		const step = Duration.toMillis(pollEvery)
		let deadline = (yield* Clock.currentTimeMillis) + Duration.toMillis(wait)

		while (true) {
			const shown = yield* windows
			const chooser = onScreen(shown, chooserTitle)

			if (Option.isSome(chooser)) return chooser

			const dialog = findOtherDialogs(shown, main.window_id).find(
				(window) => !isLoadingWindow(window) && !chooserTitle.test(window.title),
			)

			if (dialog !== undefined && Option.isSome(pid)) {
				const current = shown.find((window) => window.window_id === main.window_id) ?? main

				yield* answerOpenDialog(pid.value, dialog, current)

				deadline = (yield* Clock.currentTimeMillis) + Duration.toMillis(wait)

				continue
			}

			if ((yield* Clock.currentTimeMillis) >= deadline) return Option.none<StudioWindow>()

			yield* Effect.sleep(Duration.millis(step))
		}
	})

type Taken = "project" | "dialog"

// Studio took the file once the chooser is gone and the main window shows the project, or once it asks something, such as the unsaved project prompt, which print-prepare answers next.
const studioTook = (main: StudioWindow, project: string) =>
	windows.pipe(
		Effect.map((shown): Option.Option<Taken> => {
			if (Option.isSome(onScreen(shown, chooserTitle))) return Option.none()

			const current = shown.find((window) => window.window_id === main.window_id)

			if (current !== undefined && showsProject(current.title, project))
				return Option.some("project")

			const asking = shown.some(
				(window) =>
					window.is_on_screen && window.window_id !== main.window_id && window.title.trim() !== "",
			)

			return asking ? Option.some("dialog") : Option.none()
		}),
	)

// Studio 2.9.2 on Linux has no --single-instance, and a second Studio crashes, so the file goes through the Open Project chooser of the running Studio: the Home tab, the drawn Open Project, Ctrl+L, the path, and the chooser's Open.
export const openThroughChooser = (path: string, waits: ChooserWaits) =>
	Effect.gen(function* () {
		const timing = yield* DriverTiming
		const project = projectName(path)
		const main = pickMainWindow(yield* windows)

		if (Option.isNone(main))
			return yield* notConfirmed("Studio has no main window to open the file in")

		const home = findTab(yield* elementsOf(main.value), "Home").pipe(
			Option.flatMap((tab) => tab.index),
		)

		if (Option.isNone(home))
			return yield* notConfirmed("Studio's Home tab cannot be found in its accessibility tree")

		yield* press(main.value, home.value)
		yield* Effect.sleep(timing.settle)

		const openProject = findLabelLine(yield* readText(main.value), "Open Project")

		if (Option.isNone(openProject))
			return yield* notConfirmed("Studio's Home page shows no Open Project")

		const point = clickPoint(openProject.value)

		yield* helperCall(
			{ op: "click", window_id: main.value.window_id, x: point.x, y: point.y },
			ignored,
		)

		const chooser = yield* waitForChooser(main.value, waits.chooser)

		if (Option.isNone(chooser)) {
			const shown = yield* windows

			return yield* notConfirmed(
				`Studio's Open Project chooser did not open within ${Duration.format(waits.chooser)}`,
				{ windows: shown.map(describeWindow).join(", ") },
			)
		}

		yield* helperCall(
			{ op: "key", keys: ["ctrl", "l"], window_id: chooser.value.window_id },
			ignored,
		)
		yield* helperCall({ op: "type", text: path, window_id: chooser.value.window_id }, ignored)

		const open = findButton(yield* elementsOf(chooser.value), "Open").pipe(
			Option.flatMap((button) => button.index),
		)

		if (Option.isNone(open))
			return yield* failClosing(chooser.value, "Studio's Open Project chooser shows no Open button")

		yield* press(chooser.value, open.value)

		const taken = yield* poll(studioTook(main.value, project), waits.project)

		if (Option.isSome(taken)) return

		const stillOpen = yield* findChooser

		if (Option.isSome(stillOpen))
			return yield* failClosing(
				stillOpen.value,
				`Studio's Open Project chooser did not take ${basename(path)} within ${Duration.format(waits.project)}`,
			)

		return yield* notConfirmed(
			`Studio's window did not change to the project ${project} within ${Duration.format(waits.project)}`,
		)
	}).pipe(
		// Raising a black dialog goes through AppControls, whose Linux calls never ask for a macOS permission.
		Effect.catchTag("PermissionMissing", (error) =>
			Effect.fail(new DriverError({ reason: error.message })),
		),
		Effect.catchTag("DriverError", (error) =>
			Effect.fail(notConfirmed("Studio did not take the file", { desktopHelper: error.reason })),
		),
		// Studio's dialogs are read as the Linux backend reads them: a black one is raised before it is read.
		Effect.provideService(StudioBackend, linuxBackend),
	)

export const LinuxPrintFilesLive = Layer.effect(
	PrintFiles,
	Effect.gen(function* () {
		const { flatpakId } = yield* LinuxConfig
		const { printsPath } = yield* PrintsConfig
		const fs = yield* FileSystem.FileSystem
		const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
		const helper = yield* DesktopHelper
		const timing = yield* DriverTiming
		const driver = yield* CuaDriver
		const reader = yield* TextReader
		const controls = yield* AppControls
		const opened = yield* OpenedProjects

		return PrintFiles.of({
			studioInstalled: runProcess(
				"flatpak",
				["info", "--user", flatpakId],
				Duration.seconds(10),
			).pipe(
				Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner),
				Effect.map((output) => output.exitCode === 0),
				Effect.orElseSucceed(() => false),
			),
			download: (link) =>
				downloadPrint(printsPath, link).pipe(Effect.provideService(FileSystem.FileSystem, fs)),
			openInStudio: (path) =>
				openThroughChooser(path, chooserWaits).pipe(
					Effect.provideService(DesktopHelper, helper),
					Effect.provideService(DriverTiming, timing),
					Effect.provideService(CuaDriver, driver),
					Effect.provideService(TextReader, reader),
					Effect.provideService(AppControls, controls),
					Effect.provideService(OpenedProjects, opened),
				),
		})
	}),
)
