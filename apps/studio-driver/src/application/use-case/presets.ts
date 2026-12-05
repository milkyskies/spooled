import { basename } from "node:path"
import { Effect, Option } from "effect"
import type { PresetsDelete, PresetsImport } from "../../domain/models/command"
import {
	badRequest,
	controlMissing,
	dialogOpen,
	driverCrashed,
	notConfirmed,
	selectionMismatch,
} from "../../domain/models/failure"
import {
	type PresetComparison,
	PresetNotFound,
	type PresetsToCompare,
} from "../../domain/models/preset"
import {
	findOtherDialogs,
	importChooserTitle,
	type StudioWindow,
} from "../../domain/models/studio-window"
import { AppControls, type Checkbox } from "../../domain/services/app-controls"
import { DriverTiming } from "../../domain/services/driver-timing"
import { checkImport, PresetFiles } from "../../domain/services/preset-files"
import { dialogText, type TextLine } from "../../domain/services/screen-text"
import { StudioBackend } from "../../domain/services/studio-backend"
import { refuseOpenDialogs, studioWindows } from "./print-job"
import { clickLine, listWindows, readWindow, waitFor } from "./studio-steps"

export const importMenu = ["File", "Import", "Import Configs..."]
export const managerMenu = ["File", "Batch Preset Management"]
export const managerTitle = "Management user presets"
const resultTitle = "Import result"

const lineText = (line: TextLine) => line.text.trim().replace(/\s+/gu, " ").toLowerCase()

const findLine = (lines: ReadonlyArray<TextLine>, pattern: RegExp) =>
	Option.fromNullishOr(lines.find((line) => pattern.test(lineText(line))))

const listed = (names: ReadonlyArray<string>) => names.join(", ") || "none"

// Presses the drawn button whose text matches, or fails naming the dialog. Studio draws these buttons itself, so accessibility cannot see them.
const pressDrawn = (pid: number, dialog: StudioWindow, pattern: RegExp, what: string) =>
	Effect.gen(function* () {
		const { lines } = yield* readWindow(dialog)
		const button = findLine(lines, pattern)

		if (Option.isNone(button))
			return yield* controlMissing(`Studio's ${dialog.title} shows no ${what} button`, {
				dialog: `${dialog.title} ${dialogText(lines)}`.trim(),
			})

		yield* clickLine(pid, dialog, button.value)

		return dialogText(lines)
	})

const overwriteTitle = "Overwrite config"

// The words a dialog shows besides its own title. Empty until Studio has drawn it.
const bodyOf = (dialog: StudioWindow, lines: ReadonlyArray<TextLine>) =>
	dialogText(lines.filter((line) => line.text.trim() !== dialog.title.trim()))

const closedAfter = (pid: number, dialog: StudioWindow) =>
	Effect.gen(function* () {
		const timing = yield* DriverTiming

		return yield* waitFor(
			listWindows(pid).pipe(
				Effect.map((windows) =>
					windows.some((window) => window.window_id === dialog.window_id && window.is_on_screen)
						? Option.none()
						: Option.some(true),
				),
			),
			timing.dialogWait,
		)
	})

// One look at the dialogs the import raises. Studio asks once per preset it already holds, and "Yes to All" replaces the rest in one go. The import is over when its result is answered. A dialog Studio has not drawn yet is looked at again on the next poll.
const importStep = (pid: number, main: StudioWindow) =>
	Effect.gen(function* () {
		const dialog = findOtherDialogs(yield* listWindows(pid), main.window_id).find(
			(window) => window.title !== "Open" && window.title !== importChooserTitle,
		)

		if (dialog === undefined) return Option.none<string>()

		const { lines } = yield* readWindow(dialog)
		const body = bodyOf(dialog, lines)
		const press = (pattern: RegExp) =>
			Option.match(findLine(lines, pattern), {
				onNone: () => Effect.succeed(false),
				onSome: (button) =>
					clickLine(pid, dialog, button).pipe(
						Effect.andThen(closedAfter(pid, dialog)),
						Effect.as(true),
					),
			})

		if (dialog.title === resultTitle)
			return (yield* press(/^ok$/u)) ? Option.some(body) : Option.none<string>()

		if (dialog.title === overwriteTitle) {
			yield* press(/^yes to all$/u)

			return Option.none<string>()
		}

		if (body === "") return Option.none<string>()

		return yield* dialogOpen(
			`Studio answered the import with ${dialog.title}`,
			`${dialog.title} ${body}`.trim(),
			"Read the dialog in Studio and answer it, then import again",
		)
	})

// Puts the bundle in the folder the file panel shows and opens it from there. Answers the path of the copy, which the caller removes once Studio has read it.
const chooseInPanel = (pid: number, downloaded: string) =>
	Effect.gen(function* () {
		const controls = yield* AppControls
		const files = yield* PresetFiles
		const timing = yield* DriverTiming
		const panel = yield* waitFor(controls.openPanel(pid), timing.loadWait)

		if (Option.isNone(panel))
			return yield* controlMissing("Studio did not open its file panel for Import Configs")

		const placed = yield* files.placeForPanel(downloaded, panel.value.folder)

		if (Option.isNone(placed)) {
			yield* controls.cancelOpenPanel(pid).pipe(Effect.ignore)

			return yield* badRequest(
				`Studio's file panel opened in a folder named ${panel.value.folder}, which is not a folder Studio remembers`,
				"Open a project in Studio from a folder on the Mac, then import again",
			)
		}

		const name = basename(placed.value)
		const chosen = yield* waitFor(
			controls
				.chooseFile(pid, name)
				.pipe(Effect.map((found) => (found ? Option.some(true) : Option.none()))),
			// The panel lists a file copied into its folder only after a few seconds, longer than Studio takes to open a dialog.
			timing.loadWait,
		).pipe(Effect.tapError(() => files.removePlaced(placed.value)))

		if (Option.isNone(chosen)) {
			yield* controls.cancelOpenPanel(pid).pipe(Effect.ignore)
			yield* files.removePlaced(placed.value)

			return yield* notConfirmed(`Studio's file panel never listed ${name}`, {
				folder: panel.value.folder,
			})
		}

		return placed.value
	})

// GTK's chooser on Linux takes the bundle's absolute path, and the flatpak Studio reads the download folder, so nothing is copied.
const chooseByPath = (pid: number, downloaded: string) =>
	Effect.gen(function* () {
		const controls = yield* AppControls
		const timing = yield* DriverTiming
		const chooser = yield* waitFor(controls.openPanel(pid), timing.loadWait)

		if (Option.isNone(chooser))
			return yield* controlMissing(
				`Studio did not open its file chooser "${importChooserTitle}" for Import Configs`,
			)

		if (!(yield* controls.chooseFile(pid, downloaded))) {
			yield* controls.cancelOpenPanel(pid).pipe(Effect.ignore)

			return yield* controlMissing(`Studio's file chooser "${importChooserTitle}" shows no Open`)
		}
	})

// Imports the .bbsflmt through File > Import > Import Configs and answers Studio's questions so the file's presets replace any of the same name. Done means Studio's user folder holds every preset of the file with the file's settings.
export const importPresets = (command: PresetsImport) =>
	Effect.gen(function* () {
		const controls = yield* AppControls
		const files = yield* PresetFiles
		const timing = yield* DriverTiming
		const { fileChooser } = yield* StudioBackend
		const { pid, main, windows } = yield* studioWindows

		yield* refuseOpenDialogs(pid, windows, main)

		const download = yield* files.download(command.fileUrl)

		yield* controls.pressMenuItem(pid, importMenu)

		const placed =
			fileChooser === "folder-panel"
				? Option.some(
						yield* chooseInPanel(pid, download.path).pipe(
							Effect.tapError(() => controls.cancelOpenPanel(pid).pipe(Effect.ignore)),
						),
					)
				: yield* chooseByPath(pid, download.path).pipe(
						Effect.tapError(() => controls.cancelOpenPanel(pid).pipe(Effect.ignore)),
						Effect.as(Option.none<string>()),
					)
		const result = yield* waitFor(importStep(pid, main), timing.loadWait).pipe(
			Effect.ensuring(
				Option.match(placed, { onNone: () => Effect.void, onSome: files.removePlaced }),
			),
		)

		if (Option.isNone(result))
			return yield* notConfirmed("Studio never showed the result of the import")

		const check = checkImport(download.presets, yield* files.userPresets)

		if (check.kind === "matches") return

		return yield* notConfirmed(
			"Studio's user folder does not hold the imported presets as the file has them",
			{
				studio: result.value,
				missing: listed(check.missing),
				differing: listed(check.differing.map(({ name, keys }) => `${name} (${keys.join(", ")})`)),
			},
		)
	})

export type ManagedRow = Checkbox & { readonly position: number }

// The rows of the Filament presets tab that are presets Studio holds. Group rows carry a filament's alias and tick by themselves when all their presets are ticked, so they never count.
export const presetRows = (boxes: ReadonlyArray<Checkbox>, held: ReadonlySet<string>) =>
	boxes
		.map((box, position): ManagedRow => ({ ...box, position }))
		.filter((row) => held.has(row.label))

export const tickedNames = (rows: ReadonlyArray<ManagedRow>) =>
	rows.filter((row) => row.ticked).map((row) => row.label)

export const sameNames = (a: ReadonlyArray<string>, b: ReadonlyArray<string>) => {
	const left = new Set(a)
	const right = new Set(b)

	return left.size === right.size && [...left].every((name) => right.has(name))
}

const findManager = (pid: number) =>
	listWindows(pid).pipe(
		Effect.map((windows) =>
			Option.fromNullishOr(
				windows.find((window) => window.is_on_screen && window.title === managerTitle),
			),
		),
	)

const readRows = (pid: number, held: ReadonlySet<string>) =>
	AppControls.use((controls) => controls.checkboxes(pid, managerTitle)).pipe(
		Effect.map((boxes) => presetRows(boxes, held)),
	)

const untickAll = (pid: number, held: ReadonlySet<string>) =>
	Effect.gen(function* () {
		const controls = yield* AppControls

		for (const row of (yield* readRows(pid, held)).filter((each) => each.ticked))
			yield* controls.toggleCheckbox(pid, managerTitle, row.position)
	})

// The window opens on Printer presets, and its tabs are drawn, so the tab is found by its text.
const openFilamentTab = (pid: number, manager: StudioWindow) =>
	Effect.gen(function* () {
		const timing = yield* DriverTiming
		const { lines } = yield* readWindow(manager)
		const tab = findLine(lines, /^filament presets/u)

		if (Option.isNone(tab))
			return yield* controlMissing("Studio's preset manager shows no Filament presets tab")

		yield* clickLine(pid, manager, tab.value)
		yield* Effect.sleep(timing.settle)
	})

// Ticks exactly the named presets. Whatever the window ticked before is cleared first, and the ticks are read back before anything is deleted.
const tickExactly = (pid: number, names: ReadonlyArray<string>, held: ReadonlySet<string>) =>
	Effect.gen(function* () {
		const controls = yield* AppControls

		yield* untickAll(pid, held)

		const rows = yield* readRows(pid, held)

		for (const name of names) {
			const row = rows.find((each) => each.label === name)

			if (row !== undefined) yield* controls.toggleCheckbox(pid, managerTitle, row.position)
		}

		const ticked = tickedNames(yield* readRows(pid, held))

		if (sameNames(ticked, names)) return

		yield* untickAll(pid, held)

		return yield* selectionMismatch(
			`Studio's preset manager ticked ${listed(ticked)} instead of ${listed(names)}`,
			{ asked: listed(names), ticked: listed(ticked) },
		)
	})

// The number Studio's confirmation names, as in "1 Filament Preset will be deleted.".
export const deletedCount = (text: string) =>
	Option.fromNullishOr(
		/(\d+)\s+filament presets?\s+will be deleted/u.exec(text.toLowerCase())?.[1],
	).pipe(Option.map(Number))

const confirmDelete = (pid: number, mainWindowId: number, expected: number) =>
	Effect.gen(function* () {
		const timing = yield* DriverTiming
		const dialog = yield* waitFor(
			listWindows(pid).pipe(
				Effect.map((windows) =>
					Option.fromNullishOr(
						findOtherDialogs(windows, mainWindowId).find((window) => window.title !== managerTitle),
					),
				),
			),
			timing.dialogWait,
		)

		if (Option.isNone(dialog))
			return yield* notConfirmed("Studio did not ask to confirm the delete")

		const { lines } = yield* readWindow(dialog.value)

		if (!/will be deleted/u.test(dialogText(lines).toLowerCase())) {
			yield* pressDrawn(pid, dialog.value, /^cancel$/u, "Cancel").pipe(Effect.ignore)

			return yield* dialogOpen(
				`Studio answered Delete with ${dialog.value.title}`,
				`${dialog.value.title} ${dialogText(lines)}`.trim(),
			)
		}

		const count = deletedCount(dialogText(lines))

		if (!Option.contains(count, expected)) {
			yield* pressDrawn(pid, dialog.value, /^cancel$/u, "Cancel").pipe(Effect.ignore)

			return yield* selectionMismatch(
				`Studio was about to delete ${Option.getOrElse(Option.map(count, String), () => "an unknown number of")} presets instead of ${expected}`,
				{ dialog: dialogText(lines) },
			)
		}

		yield* pressUntilClosed(pid, dialog.value, /^delete$/u, "Delete")
	})

// Studio's confirmation opens as a modal over the preset manager, and on 2026-12-03 it ignored the first posted click on Delete and took the second. The driver presses again only while the dialog is still open, so a press never lands on the manager underneath.
const confirmPresses = 3

const pressUntilClosed = (pid: number, dialog: StudioWindow, pattern: RegExp, what: string) =>
	Effect.gen(function* () {
		for (let press = 0; press < confirmPresses; press++) {
			yield* pressDrawn(pid, dialog, pattern, what)

			if (Option.isSome(yield* closedAfter(pid, dialog))) return
		}

		const { lines } = yield* readWindow(dialog)

		return yield* notConfirmed(
			`Studio kept ${dialog.title} open after ${what} was pressed ${confirmPresses} times`,
			{
				dialog: dialogText(lines),
			},
		)
	})

const presetsGone = (names: ReadonlyArray<string>) =>
	PresetFiles.use((files) => files.userPresets).pipe(
		Effect.map((presets) => {
			const remaining = presets.filter((preset) => names.includes(preset.name))

			return remaining.length === 0 ? Option.some(true) : Option.none()
		}),
	)

// Deletes the named user presets in File > Batch Preset Management. Delete is pressed only once the window ticks exactly those presets, and done means their files are gone from Studio's user folder.
export const deletePresets = (command: PresetsDelete) =>
	Effect.gen(function* () {
		const controls = yield* AppControls
		const files = yield* PresetFiles
		const timing = yield* DriverTiming
		const { pid, main, windows } = yield* studioWindows

		yield* refuseOpenDialogs(pid, windows, main)

		const held = new Set((yield* files.userPresets).map((preset) => preset.name))
		const unknown = command.names.filter((name) => !held.has(name))

		if (unknown.length > 0)
			return yield* badRequest(
				`Studio holds no user preset named ${listed(unknown)}`,
				"Read the presets Studio holds and name only those",
			)

		yield* controls.pressMenuItem(pid, managerMenu)

		const manager = yield* waitFor(findManager(pid), timing.loadWait)

		if (Option.isNone(manager))
			return yield* controlMissing("Studio did not open Batch Preset Management")

		const close = findManager(pid).pipe(
			Effect.flatMap((still) =>
				Option.isSome(still) ? controls.closeWindow(pid, managerTitle) : Effect.void,
			),
			Effect.ignore,
		)

		yield* Effect.gen(function* () {
			yield* openFilamentTab(pid, manager.value)
			yield* tickExactly(pid, command.names, held)

			const { lines } = yield* readWindow(manager.value)
			const deleteButton = findLine(lines, /^delete$/u)

			if (Option.isNone(deleteButton)) {
				yield* untickAll(pid, held)

				return yield* controlMissing("Studio's preset manager shows no Delete button")
			}

			yield* clickLine(pid, manager.value, deleteButton.value)
			yield* confirmDelete(pid, main.window_id, command.names.length)
		}).pipe(Effect.ensuring(close))

		const gone = yield* waitFor(presetsGone(command.names), timing.loadWait)

		const after = (yield* files.userPresets).map((preset) => preset.name)

		if (Option.isNone(gone))
			return yield* notConfirmed("Studio's user folder still holds presets the driver deleted", {
				remaining: listed(after.filter((name) => command.names.includes(name))),
			})

		const lost = [...held].filter((name) => !command.names.includes(name) && !after.includes(name))

		if (lost.length > 0)
			return yield* driverCrashed(
				`Studio deleted presets the command did not name: ${listed(lost)}`,
				{
					lost: listed(lost),
					asked: listed(command.names),
				},
			)
	})

// The filament presets Studio holds, with the filament id a slot set to each would report.
export const heldPresets = PresetFiles.use((files) => files.userPresets).pipe(
	Effect.map((presets) => ({
		presets: presets.map((preset) => ({
			name: preset.name,
			filamentId: Option.liftPredicate(
				preset.settings.filament_id,
				(id): id is string => typeof id === "string" && id !== "",
			),
		})),
	})),
)

// Studio's user folder against the presets spooled would import, judged as an import is checked afterwards, so a preset Studio rewrote in its own way still matches.
export const comparePresets = ({ presets }: PresetsToCompare) =>
	PresetFiles.use((files) => files.userPresets).pipe(
		Effect.map((saved): PresetComparison => {
			const check = checkImport(presets, saved)

			if (check.kind === "matches") return { missing: [], differing: [] }

			return { missing: check.missing, differing: check.differing }
		}),
	)

export const systemPreset = (name: string) =>
	PresetFiles.use((files) => files.systemPreset(name)).pipe(
		Effect.flatMap(
			Option.match({
				onNone: () => Effect.fail(new PresetNotFound({ name })),
				onSome: (preset) => Effect.succeed(preset),
			}),
		),
	)
