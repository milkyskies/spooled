import { Data, Effect, Option } from "effect"
import {
	type AxElement,
	findButton,
	findControl,
	parseAxTree,
} from "../../domain/models/ax-element"
import type { SkipObjects } from "../../domain/models/command"
import {
	badRequest,
	controlMissing,
	DialogOpen,
	dialogOpen,
	type FailureDetail,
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
import { Evidence } from "../../domain/services/evidence"
import { dialogText } from "../../domain/services/screen-text"
import {
	confirmationOf,
	readSkipDialog,
	SkipDialog,
	skipButtonLabel,
	skipDialogTitle,
} from "../../domain/services/skip-dialog"
import { clearHarmlessDialogs } from "./clear-harmless"
import { DialogView, viewDialog } from "./dialog-view"
import { type DevicePage, readElements } from "./open-device-page"
import { listWindows, waitFor, waitGone } from "./studio-steps"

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

type Opened = Data.TaggedEnum<{
	Nothing: object
	Other: { readonly window: StudioWindow }
	// The dialog as last read when the wait ended.
	Skip: { readonly window: StudioWindow; readonly dialog: SkipDialog }
}>
const Opened = Data.taggedEnum<Opened>()

const openedSince = (pid: number, mainWindowId: number, before: ReadonlySet<number>) =>
	listWindows(pid).pipe(
		Effect.map((windows) =>
			windows.filter(
				(window) =>
					window.is_on_screen && window.window_id !== mainWindowId && !before.has(window.window_id),
			),
		),
	)

const onScreen = (pid: number) =>
	listWindows(pid).pipe(
		Effect.map(
			(windows) =>
				new Set(windows.filter((window) => window.is_on_screen).map((window) => window.window_id)),
		),
	)

// The first window that appeared after the press decides. The Skip Objects dialog shows Loading while Studio downloads the plate's files from the printer, so it is read until it lists its objects, says the download failed, or loadWait ends.
const awaitOpened = (pid: number, mainWindowId: number, before: ReadonlySet<number>) =>
	Effect.gen(function* () {
		const timing = yield* DriverTiming
		const first = yield* waitFor(
			openedSince(pid, mainWindowId, before).pipe(
				Effect.map((windows) => Option.fromNullishOr(windows[0])),
			),
			timing.dialogWait,
		)

		if (Option.isNone(first)) return Opened.Nothing()

		const window = first.value

		if (window.title !== skipDialogTitle) return Opened.Other({ window })

		let dialog: SkipDialog = SkipDialog.Loading()

		yield* waitFor(
			treeOf(pid, window).pipe(
				Effect.map((tree) => {
					dialog = readSkipDialog(tree)

					return dialog._tag === "Listed" || dialog._tag === "LoadFailed"
						? Option.some(true)
						: Option.none()
				}),
			),
			timing.loadWait,
		)

		return Opened.Skip({ window, dialog })
	})

// Saves evidence while the window is still open, then sends Escape to it alone.
const closeOpened = (pid: number, window: StudioWindow) =>
	Effect.gen(function* () {
		const evidence = yield* Evidence
		const saved = yield* evidence.capture("skip-objects-dialog")

		yield* CuaDriver.use((driver) => driver.pressKey(pid, "escape", window.window_id))

		const closed = Option.isSome(yield* waitGone(pid, window))
		const detail: FailureDetail = Object.fromEntries(
			Object.entries(saved).map(([key, value]) => [`dialog-${key}`, value]),
		)

		return { closed, detail }
	})

// A dialog's words, read before it is closed. Nothing is clicked in it.
const wordsOf = (pid: number, window: StudioWindow) =>
	viewDialog(pid, window).pipe(
		Effect.map(
			DialogView.$match({
				Painted: ({ lines }) => dialogText(lines),
				Blank: () => "",
			}),
		),
	)

const closeOther = (pid: number, window: StudioWindow) =>
	Effect.gen(function* () {
		const text = yield* wordsOf(pid, window)
		const { closed, detail } = yield* closeOpened(pid, window)

		return new DialogOpen({
			message: `Studio opened ${window.title} when the driver pressed ${skipButtonLabel}, and ${closed ? "the driver closed it" : "it stayed open after Escape"}`,
			retry: "after-fix",
			fix: "Look at the evidence saved with this failure, and close the window in Studio if it is still open",
			detail: { dialog: text, closed: closed ? "yes" : "no", ...detail },
		})
	})

// The confirmation sits above the dialog, so it takes its Escape first. A wx dialog answers Escape as Cancel, and the confirmation has no Cancel button of its own. Only called after the preflight found no such window, so every one here is the driver's own.
const closeSkipWindows = (pid: number, dialog: StudioWindow) =>
	Effect.gen(function* () {
		const driver = yield* CuaDriver
		const timing = yield* DriverTiming
		const open = yield* skipWindows(pid)
		const topFirst = [...open].sort(
			(a, b) => Number(a.window_id === dialog.window_id) - Number(b.window_id === dialog.window_id),
		)

		for (const window of topFirst) {
			yield* driver.pressKey(pid, "escape", window.window_id)
			yield* Effect.sleep(timing.settle)
		}
	})

const press = (pid: number, window: StudioWindow, element: AxElement, label: string) =>
	Option.match(element.index, {
		onSome: (index) => CuaDriver.use((driver) => driver.pressElement(pid, window.window_id, index)),
		onNone: () => Effect.fail(controlMissing(`Studio's ${label} cannot be pressed`)),
	})

const namesOf = (names: ReadonlyArray<string>) => names.join(", ")

type Asked = Data.TaggedEnum<{
	Other: { readonly window: StudioWindow }
	Confirm: { readonly window: StudioWindow; readonly elements: ReadonlyArray<AxElement> }
}>
const Asked = Data.taggedEnum<Asked>()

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
		const button = findControl(elements, skipButtonLabel)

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

		const before = yield* onScreen(pid)

		yield* press(pid, page.window, button.value, `${skipButtonLabel} button`)

		const opened = yield* awaitOpened(pid, page.window.window_id, before)

		if (opened._tag === "Nothing")
			return yield* notConfirmed(
				`Studio opened no window when the driver pressed ${skipButtonLabel}. Studio greys ${skipButtonLabel} until the print is past its preparation, and the Linux tree cannot show that`,
			)

		if (opened._tag === "Other")
			return yield* Effect.flatMap(closeOther(pid, opened.window), Effect.fail)

		const { window, dialog } = opened

		if (dialog._tag === "Loading") {
			yield* closeSkipWindows(pid, window)

			return yield* notConfirmed("Studio's Skip Objects dialog did not load the plate's objects")
		}

		if (dialog._tag === "Unrecognised") {
			const text = yield* wordsOf(pid, window)
			const { closed, detail } = yield* closeOpened(pid, window)

			return yield* controlMissing(
				"Studio's Skip Objects dialog shows nothing the driver recognises",
				{
					dialog: text,
					closed: closed ? "yes" : "no",
					...detail,
				},
			)
		}

		if (dialog._tag === "LoadFailed") {
			yield* closeSkipWindows(pid, window)

			return yield* printerRefused(
				"Studio could not load the plate's objects from the printer",
				"Check that Studio reaches the printer, then send the skip again",
				{ dialog: dialog.text },
			)
		}

		const plate = [...command.objects].sort((a, b) => a.id - b.id)
		const shown = dialog.rows.map((row) => row.name)

		if (shown.length !== plate.length || shown.some((name, index) => name !== plate[index]?.name)) {
			yield* closeSkipWindows(pid, window)

			return yield* selectionMismatch(
				"Studio lists other objects than spooled's copy of the plate",
				{ studio: namesOf(shown), spooled: namesOf(plate.map((object) => object.name)) },
			)
		}

		const positions = command.objectIds.map((id) => plate.findIndex((object) => object.id === id))

		if (positions.some((position) => position < 0)) {
			yield* closeSkipWindows(pid, window)

			return yield* badRequest(
				"The skip names an object that is not on the printing plate",
				"Read the plate's objects again and choose from them",
			)
		}

		const rows = positions.flatMap((position) =>
			Option.toArray(Option.fromNullishOr(dialog.rows[position])),
		)

		if (rows.some((row) => row.disabled)) {
			yield* closeSkipWindows(pid, window)

			return yield* badRequest(
				"Studio shows an object of the skip as already skipped",
				"Read the printer's skipped objects again and leave those out",
			)
		}

		for (const row of rows) yield* press(pid, window, row.toggle, `checkbox for ${row.name}`)

		const ticked = readSkipDialog(yield* treeOf(pid, window))

		if (ticked._tag !== "Listed" || !Option.contains(ticked.selected, rows.length)) {
			yield* closeSkipWindows(pid, window)

			return yield* selectionMismatch("Studio did not tick exactly the objects to skip", {
				asked: String(rows.length),
				ticked:
					ticked._tag === "Listed"
						? Option.match(ticked.selected, { onNone: () => "unknown", onSome: String })
						: "unknown",
			})
		}

		const beforeSkip = yield* onScreen(pid)

		yield* press(pid, window, ticked.skip, "Skip button")

		const asked = yield* waitFor(
			Effect.gen(function* () {
				const other = (yield* openedSince(pid, page.window.window_id, beforeSkip)).find(
					(each) => each.title !== skipDialogTitle,
				)

				if (other !== undefined) return Option.some<Asked>(Asked.Other({ window: other }))

				return Option.map(yield* findConfirmation(pid), (found): Asked => Asked.Confirm(found))
			}),
			timing.dialogWait,
		)

		if (Option.isNone(asked)) {
			yield* closeSkipWindows(pid, window)

			return yield* notConfirmed("Studio did not ask to confirm the skip")
		}

		if (asked.value._tag === "Other") {
			const failure = yield* closeOther(pid, asked.value.window)

			yield* closeSkipWindows(pid, window)

			return yield* failure
		}

		const confirmation = asked.value
		const answer = confirmationOf(confirmation.elements, rows.length)

		if (answer._tag === "Unexpected") {
			yield* closeSkipWindows(pid, window)

			return yield* badRequest(
				`Studio asked something else before skipping: ${answer.text}`,
				"Choose fewer objects. Skipping every object left would stop the print, and spooled's Stop does that",
			)
		}

		yield* press(pid, confirmation.window, answer.continueButton, "Continue button")

		const closed = yield* waitFor(
			skipWindows(pid).pipe(
				Effect.map((open) => (open.length === 0 ? Option.some(true) : Option.none())),
			),
			timing.dialogWait,
		)

		if (Option.isNone(closed))
			return yield* notConfirmed("Studio's Skip Objects dialog stayed open after Continue")
	})
