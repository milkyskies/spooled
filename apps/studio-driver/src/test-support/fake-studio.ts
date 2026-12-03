import { readFileSync } from "node:fs"
import { Duration, Effect, Layer, Option, Schema } from "effect"
import { infoDialogTitle, StudioWindow } from "../domain/models/studio-window"
import { CuaDriver, type Screenshot, TextReader } from "../domain/services/cua-driver"
import { DriverTiming } from "../domain/services/driver-timing"
import { PrintFiles } from "../domain/services/print-file"
import { TextLine } from "../domain/services/screen-text"
import {
	IdGeneratorLive,
	MemoryCommandStoreLive,
	MemoryPreparedPrintsLive,
	StudioLockLive,
} from "../infrastructure/memory-command-store"
import { preprintCheckShot, sendReadyShot } from "./print-dialogs"

const fixture = (name: string) => readFileSync(new URL(`../../fixtures/${name}`, import.meta.url))

const ocrFixture = (name: string) =>
	Schema.decodeUnknownSync(Schema.Array(TextLine))(JSON.parse(fixture(name).toString("utf8")))

export const studioPid = 41756
export const mainWindowId = 30934
export const dialogWindowId = 31600
// Studio's own Send print job window, hidden in windows.json until a print opens it.
export const sendWindowId = 31427
export const downloadedPath = "/tmp/spooled-studio-driver/hook.gcode.3mf"

export const devicePrintingTree = fixture("device-printing.tree.md").toString("utf8")
export const prepareTabTree = fixture("prepare-tab.tree.md").toString("utf8")

const savedWindows = Schema.decodeUnknownSync(
	Schema.Struct({ windows: Schema.Array(StudioWindow) }),
)(JSON.parse(fixture("windows.json").toString("utf8"))).windows

export type Shot = Screenshot & { readonly lines: ReadonlyArray<TextLine> }

// The Device page in the light theme, read by Vision on 2026-12-03 during a print. Only its text is kept.
export const devicePageLines = ocrFixture("device-printing.ocr.json")

// The Device page in the dark theme on 2026-12-03, with the camera video blanked out except its Live badge.
export const cameraPlayingShot: Shot = {
	png: new Uint8Array(fixture("camera-playing.png")),
	width: 1880,
	height: 1140,
	lines: ocrFixture("camera-playing.ocr.json"),
}

// The same page after its Camera panel's stop button was clicked.
export const cameraStoppedShot: Shot = {
	png: new Uint8Array(fixture("camera-stopped.png")),
	width: 1880,
	height: 1140,
	lines: ocrFixture("camera-stopped.ocr.json"),
}

// The confirmation Studio opened when Lamp was pressed during a print, the only "Bambu Studio info" dialog seen so far.
export const lightDialogShot: Shot = {
	png: new Uint8Array(fixture("light-dialog.png")),
	width: 1738,
	height: 398,
	lines: ocrFixture("light-dialog.ocr.json"),
}

export type FakeStudio = {
	running: boolean
	tree: string
	// The tree the main window shows once its Device tab is clicked.
	deviceTree: string
	mainShot: Shot
	// What a press of each element index opens, if anything.
	dialogOnPress: Map<number, Shot>
	dialog: Option.Option<Shot>
	dialogTitle: string
	// False keeps a dialog open whatever is clicked in it.
	dialogCloses: boolean
	presses: Array<number>
	clicks: Array<{ windowId: number; x: number; y: number }>
	keys: Array<string>
	studioInstalled: boolean
	slicedPlates: ReadonlyArray<number>
	opened: Array<string>
	// The tree the main window shows once Studio loaded a file: the Preview tab with its print button.
	loadedTree: string
	// A dialog Studio raises while it loads the file, if any.
	loadDialog: Option.Option<{ readonly title: string; readonly shot: Shot }>
	// The Send print job dialog that Print plate opens, and what pressing its Send button does.
	sendShot: Shot
	sendDialog: Option.Option<Shot>
	onSend: "closes" | "fails" | "preprint"
	preprintShot: Shot
}

export const makeFakeStudio = (overrides: Partial<FakeStudio> = {}): FakeStudio => ({
	running: true,
	tree: devicePrintingTree,
	deviceTree: devicePrintingTree,
	mainShot: cameraStoppedShot,
	dialogOnPress: new Map(),
	dialog: Option.none(),
	dialogTitle: infoDialogTitle,
	dialogCloses: true,
	presses: [],
	clicks: [],
	keys: [],
	studioInstalled: true,
	slicedPlates: [1],
	opened: [],
	loadedTree: prepareTabTree,
	loadDialog: Option.none(),
	sendShot: sendReadyShot,
	sendDialog: Option.none(),
	onSend: "closes",
	preprintShot: preprintCheckShot,
	...overrides,
})

const emptyShot: Shot = { png: new Uint8Array(1), width: 10, height: 10, lines: [] }

const dialogWindow = (title: string): StudioWindow => ({
	window_id: dialogWindowId,
	title,
	layer: 0,
	is_on_screen: true,
	bounds: { width: 869, height: 199 },
})

const showsPrintButton = (tree: string) => tree.includes('"Print plate"')

// Stands in for cua-driver and Vision with saved trees and screenshots, and records every press and click.
export const fakeStudioLayer = (studio: FakeStudio) => {
	const shotFor = (windowId: number) => {
		if (windowId === dialogWindowId) return Option.getOrElse(studio.dialog, () => studio.mainShot)

		if (windowId === sendWindowId) return Option.getOrElse(studio.sendDialog, () => emptyShot)

		return studio.mainShot
	}
	const shots = () => [
		studio.mainShot,
		...Option.toArray(studio.dialog),
		...Option.toArray(studio.sendDialog),
	]

	const clickSendDialog = (x: number, y: number) => {
		const send = studio.sendDialog.pipe(
			Option.flatMap((shot) =>
				Option.fromNullishOr(shot.lines.find((line) => line.text === "Send")),
			),
		)
		const hit = Option.exists(
			send,
			(line) => x === line.x + line.width / 2 && y === line.y + line.height / 2,
		)

		if (!hit) return

		switch (studio.onSend) {
			case "closes":
				studio.sendDialog = Option.none()
				return
			case "fails":
				studio.sendDialog = Option.some(sendFailedLines(studio.sendShot))
				return
			case "preprint":
				studio.dialog = Option.some(studio.preprintShot)
				studio.dialogTitle = "Pre-print check"
				return
		}
	}

	const driver = CuaDriver.of({
		findRunningApp: () =>
			Effect.sync(() => (studio.running ? Option.some(studioPid) : Option.none())),
		listWindows: () =>
			Effect.sync(() => [
				...savedWindows.map((window) =>
					window.window_id === sendWindowId
						? { ...window, is_on_screen: Option.isSome(studio.sendDialog) }
						: window,
				),
				...Option.toArray(Option.as(studio.dialog, dialogWindow(studio.dialogTitle))),
			]),
		windowTree: () => Effect.sync(() => studio.tree),
		screenshot: (windowId) => Effect.sync(() => shotFor(windowId)),
		pressElement: (_pid, _windowId, index) =>
			Effect.sync(() => {
				studio.presses.push(index)

				if (showsPrintButton(studio.tree) && index === 2) {
					studio.sendDialog = Option.some(studio.sendShot)

					return
				}

				studio.dialog = Option.fromNullishOr(studio.dialogOnPress.get(index))
			}),
		clickAt: (_pid, windowId, x, y) =>
			Effect.sync(() => {
				studio.clicks.push({ windowId, x, y })

				if (windowId === mainWindowId && studio.tree !== studio.deviceTree)
					studio.tree = studio.deviceTree
				else if (windowId === mainWindowId && studio.mainShot === cameraPlayingShot)
					studio.mainShot = cameraStoppedShot

				if (windowId === dialogWindowId && studio.dialogCloses) {
					studio.dialog = Option.none()
					studio.dialogTitle = infoDialogTitle
				}

				if (windowId === sendWindowId) clickSendDialog(x, y)
			}),
		maxImageDimension: Effect.succeed(1568),
		pressKey: (_pid, key) =>
			Effect.sync(() => {
				studio.keys.push(key)

				if (key === "escape") studio.sendDialog = Option.none()
			}),
	})

	const files = PrintFiles.of({
		download: () => Effect.succeed({ path: downloadedPath, slicedPlates: studio.slicedPlates }),
		openInStudio: (path) =>
			Effect.sync(() => {
				studio.opened.push(path)
				studio.tree = studio.loadedTree

				if (Option.isSome(studio.loadDialog)) {
					studio.dialog = Option.some(studio.loadDialog.value.shot)
					studio.dialogTitle = studio.loadDialog.value.title
				}
			}),
		studioInstalled: Effect.sync(() => studio.studioInstalled),
	})

	const reader = TextReader.of({
		read: (png) => Effect.sync(() => shots().find((shot) => shot.png === png)?.lines ?? []),
	})

	return Layer.mergeAll(
		Layer.succeed(CuaDriver, driver),
		Layer.succeed(TextReader, reader),
		Layer.succeed(DriverTiming, {
			settle: Duration.millis(1),
			dialogWait: Duration.millis(30),
			pollEvery: Duration.millis(1),
			commandTimeout: Duration.seconds(2),
			loadWait: Duration.millis(30),
			sendWait: Duration.millis(30),
			printTimeout: Duration.seconds(2),
		}),
		Layer.succeed(PrintFiles, files),
		MemoryCommandStoreLive,
		MemoryPreparedPrintsLive,
		StudioLockLive,
		IdGeneratorLive,
	)
}

// The dialog as Studio leaves it after a failed send: the same window with the failure in its status line.
const sendFailedLines = (shot: Shot): Shot => ({
	...shot,
	lines: [
		...shot.lines,
		{
			text: "Failed to send the print job. Please try again.",
			x: 60,
			y: 1180,
			width: 700,
			height: 28,
		},
	],
})
