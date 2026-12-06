import { Effect, Option } from "effect"
import { type AxElement, findButton, parseAxTree } from "../../domain/models/ax-element"
import type { SkipObjects } from "../../domain/models/command"
import {
	badRequest,
	controlMissing,
	dialogOpen,
	notConfirmed,
	printerRefused,
	selectionMismatch,
} from "../../domain/models/failure"
import {
	findInfoDialog,
	findSendDialog,
	type StudioWindow,
} from "../../domain/models/studio-window"
import { CuaDriver } from "../../domain/services/cua-driver"
import { DriverTiming } from "../../domain/services/driver-timing"
import {
	confirmationOf,
	readSkipDialog,
	type SkipDialog,
	skipButtonLabel,
	skipDialogTitle,
} from "../../domain/services/skip-dialog"
import { clearHarmlessDialogs } from "./clear-harmless"
import { type DevicePage, readElements } from "./open-device-page"
import { listWindows, waitFor } from "./studio-steps"

const skipWindows = (pid: number) =>
	listWindows(pid).pipe(
		Effect.map((windows) =>
			windows.filter((window) => window.is_on_screen && window.title === skipDialogTitle),
		),
	)

const treeOf = (pid: number, window: StudioWindow) =>
	CuaDriver.use((driver) => driver.windowTree(pid, window.window_id))

// Studio titles the dialog and its confirmation alike, so the confirmation is told apart by its Continue button.
const findConfirmation = (pid: number) =>
	Effect.gen(function* () {
		for (const window of yield* skipWindows(pid)) {
			const elements = parseAxTree(yield* treeOf(pid, window))

			if (Option.isSome(findButton(elements, "Continue"))) return Option.some({ window, elements })
		}

		return Option.none<{ window: StudioWindow; elements: ReadonlyArray<AxElement> }>()
	})

type Loaded = Exclude<SkipDialog, { readonly _tag: "Loading" }>

// The dialog first shows Loading while Studio downloads the plate's files from the printer, so it counts as found once it lists its objects or says the download failed.
const findLoadedDialog = (pid: number) =>
	Effect.gen(function* () {
		for (const window of yield* skipWindows(pid)) {
			const dialog = readSkipDialog(yield* treeOf(pid, window))

			if (dialog._tag !== "Loading") return Option.some({ window, dialog })
		}

		return Option.none<{ window: StudioWindow; dialog: Loaded }>()
	})

// The confirmation sits above the dialog, so each open window takes its own Escape. A wx dialog answers Escape as Cancel, and the confirmation has no Cancel button of its own.
const closeSkipWindows = (pid: number) =>
	Effect.gen(function* () {
		const driver = yield* CuaDriver
		const timing = yield* DriverTiming

		for (const _window of yield* skipWindows(pid)) {
			yield* driver.pressKey(pid, "escape")
			yield* Effect.sleep(timing.settle)
		}
	})

const press = (pid: number, window: StudioWindow, element: AxElement, label: string) =>
	Option.match(element.index, {
		onSome: (index) => CuaDriver.use((driver) => driver.pressElement(pid, window.window_id, index)),
		onNone: () => Effect.fail(controlMissing(`Studio's ${label} cannot be pressed`)),
	})

const namesOf = (names: ReadonlyArray<string>) => names.join(", ")

// Ticks the asked objects in Studio's Skip Objects dialog, presses Skip and answers the confirmation. Succeeding means Studio took the skip, not that the printer skipped anything.
export const skipObjects = (command: SkipObjects, page: DevicePage) =>
	Effect.gen(function* () {
		const timing = yield* DriverTiming
		const pid = page.pid

		yield* clearHarmlessDialogs(pid, page.window)

		if (Option.isSome(findSendDialog(yield* listWindows(pid))))
			return yield* dialogOpen(
				"Studio shows the Send print job dialog, which blocks its other windows",
				"",
				"Send or cancel the prepared print first",
			)

		if (
			Option.isSome(findInfoDialog(yield* listWindows(pid))) ||
			(yield* skipWindows(pid)).length > 0
		)
			return yield* dialogOpen("Studio already shows a dialog", "")

		const elements = yield* readElements(pid, page.window.window_id)
		const button = findButton(elements, skipButtonLabel)

		if (Option.isNone(button))
			return yield* printerRefused(
				`Studio's Device page shows no ${skipButtonLabel} button`,
				"Studio shows it only while a print runs on a printer that can skip objects. Look at Studio's Device tab",
			)

		if (button.value.disabled)
			return yield* printerRefused(
				`Studio shows the ${skipButtonLabel} button greyed out`,
				"Studio allows a skip only once the print is past its preparation. Wait for the first layer, then send the skip again",
			)

		yield* press(pid, page.window, button.value, `${skipButtonLabel} button`)

		const loaded = yield* waitFor(findLoadedDialog(pid), timing.loadWait)

		if (Option.isNone(loaded)) {
			yield* closeSkipWindows(pid)

			return yield* notConfirmed("Studio's Skip Objects dialog did not load the plate's objects")
		}

		const { window, dialog } = loaded.value

		if (dialog._tag === "LoadFailed") {
			yield* closeSkipWindows(pid)

			return yield* printerRefused(
				"Studio could not load the plate's objects from the printer",
				"Check that Studio reaches the printer, then send the skip again",
				{ dialog: dialog.text },
			)
		}

		const plate = [...command.objects].sort((a, b) => a.id - b.id)
		const shown = dialog.rows.map((row) => row.name)

		if (shown.length !== plate.length || shown.some((name, index) => name !== plate[index]?.name)) {
			yield* closeSkipWindows(pid)

			return yield* selectionMismatch(
				"Studio lists other objects than spooled's copy of the plate",
				{ studio: namesOf(shown), spooled: namesOf(plate.map((object) => object.name)) },
			)
		}

		const positions = command.objectIds.map((id) => plate.findIndex((object) => object.id === id))

		if (positions.some((position) => position < 0)) {
			yield* closeSkipWindows(pid)

			return yield* badRequest(
				"The skip names an object that is not on the printing plate",
				"Read the plate's objects again and choose from them",
			)
		}

		const rows = positions.flatMap((position) =>
			Option.toArray(Option.fromNullishOr(dialog.rows[position])),
		)

		if (rows.some((row) => row.disabled)) {
			yield* closeSkipWindows(pid)

			return yield* badRequest(
				"Studio shows an object of the skip as already skipped",
				"Read the printer's skipped objects again and leave those out",
			)
		}

		for (const row of rows) yield* press(pid, window, row.toggle, `checkbox for ${row.name}`)

		const ticked = readSkipDialog(yield* treeOf(pid, window))

		if (ticked._tag !== "Listed" || !Option.contains(ticked.selected, rows.length)) {
			yield* closeSkipWindows(pid)

			return yield* selectionMismatch("Studio did not tick exactly the objects to skip", {
				asked: String(rows.length),
				ticked:
					ticked._tag === "Listed"
						? Option.match(ticked.selected, { onNone: () => "unknown", onSome: String })
						: "unknown",
			})
		}

		yield* press(pid, window, ticked.skip, "Skip button")

		const confirmation = yield* waitFor(findConfirmation(pid), timing.dialogWait)

		if (Option.isNone(confirmation)) {
			yield* closeSkipWindows(pid)

			return yield* notConfirmed("Studio did not ask to confirm the skip")
		}

		const answer = confirmationOf(confirmation.value.elements, rows.length)

		if (answer._tag === "Unexpected") {
			yield* closeSkipWindows(pid)

			return yield* badRequest(
				`Studio asked something else before skipping: ${answer.text}`,
				"Choose fewer objects. Skipping every object left would stop the print, and spooled's Stop does that",
			)
		}

		yield* press(pid, confirmation.value.window, answer.continueButton, "Continue button")

		const closed = yield* waitFor(
			skipWindows(pid).pipe(
				Effect.map((open) => (open.length === 0 ? Option.some(true) : Option.none())),
			),
			timing.dialogWait,
		)

		if (Option.isNone(closed))
			return yield* notConfirmed("Studio's Skip Objects dialog stayed open after Continue")
	})
