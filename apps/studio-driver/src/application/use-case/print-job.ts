import { Data, Duration, Effect, Option } from "effect"
import { type AxElement, findButton } from "../../domain/models/ax-element"
import type { PrintCancel, PrintPrepare, PrintSend, SlotMapping } from "../../domain/models/command"
import {
	badRequest,
	type CommandError,
	controlMissing,
	dialogOpen,
	notConfirmed,
	printerRefused,
	studioMissing,
} from "../../domain/models/failure"
import {
	findOtherDialogs,
	findSendDialog,
	pickMainWindow,
	type StudioWindow,
} from "../../domain/models/studio-window"
import { IdGenerator, PreparedPrints } from "../../domain/repositories/command-store"
import { CuaDriver, type Screenshot } from "../../domain/services/cua-driver"
import { DriverTiming } from "../../domain/services/driver-timing"
import { PrintFiles } from "../../domain/services/print-file"
import { dialogText, labelKey, type TextLine } from "../../domain/services/screen-text"
import {
	blockingStatus,
	findSendButton,
	isSyncing,
	printerName,
	readMapping,
	sendEnabled,
	sendFailed,
	showsPrinter,
} from "../../domain/services/send-dialog"
import { StudioBackend } from "../../domain/services/studio-backend"
import { missingStudio, pressDeviceTab, readElements, studioBundleId } from "./open-device-page"
import { clickLine, listWindows, readWindow, waitFor } from "./studio-steps"

export type PrintResult = {
	readonly mapping: Option.Option<ReadonlyArray<SlotMapping>>
	readonly prepareId: Option.Option<string>
}

const noResult: PrintResult = { mapping: Option.none(), prepareId: Option.none() }

// The labels Studio's print button takes. Its drop-down relabels it, and only "Print plate" opens the Send print job dialog for the current plate; "Send" saves the file to the printer's storage instead.
const printButtonLabels = [
	"Print plate",
	"Print all",
	"Send",
	"Send all",
	"Export plate sliced file",
	"Export all sliced file",
	"Send to BFMC",
	"Send to Multi-device",
]

const findPrintButton = (elements: ReadonlyArray<AxElement>) =>
	Option.firstSomeOf(printButtonLabels.map((label) => findButton(elements, label)))

const printButtonKeys = new Set(printButtonLabels.map(labelKey))

// The print button as the accessibility tree lists it, or as a screenshot shows it where Studio leaves it out of the tree.
type PrintButton = Data.TaggedEnum<{
	Listed: { readonly element: AxElement }
	Drawn: { readonly line: TextLine }
}>
const PrintButton = Data.taggedEnum<PrintButton>()

const findDrawnPrintButton = (lines: ReadonlyArray<TextLine>) =>
	Option.fromNullishOr(lines.find((line) => printButtonKeys.has(labelKey(line.text))))

const showsPrintButton = (pid: number, main: StudioWindow) =>
	Effect.gen(function* () {
		const { printButton } = yield* StudioBackend

		if (printButton === "tree")
			return findPrintButton(yield* readElements(pid, main.window_id)).pipe(
				Option.map((element): PrintButton => PrintButton.Listed({ element })),
			)

		const { lines } = yield* readWindow(main)

		return findDrawnPrintButton(lines).pipe(
			Option.map((line): PrintButton => PrintButton.Drawn({ line })),
		)
	})

// Patterns read a label key, with its spaces removed.
const findLine = (lines: ReadonlyArray<TextLine>, pattern: RegExp) =>
	Option.fromNullishOr(lines.find((line) => pattern.test(labelKey(line.text))))

const seconds = (duration: Duration.Duration) => Duration.toSeconds(duration)

export const studioWindows = Effect.gen(function* () {
	const driver = yield* CuaDriver
	const pid = yield* driver.findRunningApp(studioBundleId)

	if (Option.isNone(pid)) return yield* missingStudio("Bambu Studio is not running")

	const windows = yield* driver.listWindows(pid.value)
	const main = pickMainWindow(windows)

	if (Option.isNone(main)) return yield* missingStudio("Bambu Studio has no main window open")

	return { pid: pid.value, main: main.value, windows }
})

// A dialog Studio already shows was put there by someone else, so the driver reads it and leaves it alone.
export const refuseOpenDialogs = (windows: ReadonlyArray<StudioWindow>, main: StudioWindow) =>
	Effect.gen(function* () {
		const sendDialog = findSendDialog(windows)

		if (Option.isSome(sendDialog))
			return yield* dialogOpen(
				"Studio already shows the Send print job dialog",
				"",
				"Send or cancel that print first",
			)

		const other = findOtherDialogs(windows, main.window_id)[0]

		if (other === undefined) return

		const { lines } = yield* readWindow(other)

		return yield* dialogOpen(
			`Studio already shows a dialog: ${other.title}`,
			`${other.title} ${dialogText(lines)}`.trim(),
		)
	})

// The print button lives on Studio's Prepare and Preview tabs and is absent from the Device tab. Starting from the Device tab makes the button's appearance the sign that Studio loaded the new file and switched to Preview, and not a leftover from the project that was open before.
const leavePlater = (pid: number, main: StudioWindow) =>
	Effect.gen(function* () {
		if (Option.isNone(yield* showsPrintButton(pid, main))) return

		if (!main.is_on_screen)
			return yield* studioMissing(
				"Studio's window is minimised or hidden, so the driver cannot switch it to the Device tab before loading the file",
				"Show Studio's main window on its screen: the Mac's, or display :77 on Linux",
			)

		const timing = yield* DriverTiming

		yield* pressDeviceTab(pid, main)
		yield* Effect.sleep(timing.settle)

		if (Option.isSome(yield* showsPrintButton(pid, main)))
			return yield* notConfirmed("Studio did not switch to the Device tab before loading the file")
	})

// Answers one dialog Studio raises while it loads a file. Unsaved work is never thrown away: the unsaved project prompt is cancelled and the print fails.
const answerLoadDialog = (pid: number, dialog: StudioWindow) =>
	Effect.gen(function* () {
		const { lines } = yield* readWindow(dialog)
		const text = dialogText(lines)
		const press = (pattern: RegExp) =>
			Option.match(findLine(lines, pattern), {
				onNone: () => Effect.void,
				onSome: (line) => clickLine(pid, dialog, line),
			})

		if (/save$/iu.test(dialog.title) || /unsaved changes/iu.test(text)) {
			yield* press(/^cancel$/u)

			return yield* dialogOpen(
				"Studio's open project has unsaved changes, and the driver does not throw work away",
				text,
				"Save or close the open project in Studio, then start the print again",
			)
		}

		if (/^(customizedpreset|modifiedg-codes)$/u.test(labelKey(dialog.title))) {
			yield* press(/^ok$/u)

			return
		}

		yield* press(/^(ok|cancel|close|no)$/u)

		return yield* dialogOpen(
			`Studio answered while loading the file: ${dialog.title}`,
			`${dialog.title} ${text}`.trim(),
		)
	})

const loadStep = (pid: number, main: StudioWindow) =>
	Effect.gen(function* () {
		const dialog = findOtherDialogs(yield* listWindows(pid), main.window_id)[0]

		if (dialog !== undefined) {
			yield* answerLoadDialog(pid, dialog)

			return Option.none<PrintButton>()
		}

		return yield* showsPrintButton(pid, main)
	})

const buttonLabel = (button: PrintButton) =>
	PrintButton.$match(button, {
		Listed: ({ element }) =>
			Option.getOrElse(
				Option.orElse(element.title, () => element.help),
				() => "",
			).trim(),
		Drawn: ({ line }) => line.text.trim(),
	})

const pressListedButton = (pid: number, main: StudioWindow, button: AxElement) =>
	Effect.gen(function* () {
		if (button.disabled)
			return yield* printerRefused(
				"Studio shows Print plate greyed out",
				"Look at Studio's Preview tab for why it cannot print the plate",
			)

		const index = button.index

		if (Option.isNone(index))
			return yield* controlMissing("Studio's Print plate button cannot be pressed")

		yield* CuaDriver.use((driver) => driver.pressElement(pid, main.window_id, index.value))
	})

// A drawn button shows no greyed-out state the driver can read, so a grey Print plate shows up as a Send print job dialog that never opens.
const pressPrintPlate = (pid: number, main: StudioWindow, button: PrintButton) =>
	Effect.gen(function* () {
		const label = buttonLabel(button)

		if (labelKey(label) !== "printplate")
			return yield* badRequest(
				`Studio's print button is set to "${label}"`,
				"Switch Studio's print button back to Print plate",
			)

		yield* PrintButton.$match(button, {
			Listed: ({ element }) => pressListedButton(pid, main, element),
			Drawn: ({ line }) => clickLine(pid, main, line),
		})
	})

type DialogView = {
	readonly window: StudioWindow
	readonly lines: ReadonlyArray<TextLine>
	readonly screenshot: Screenshot
}

const viewSendDialog = (pid: number) =>
	Effect.gen(function* () {
		const dialog = findSendDialog(yield* listWindows(pid))

		if (Option.isNone(dialog)) return Option.none<DialogView>()

		const { screenshot, lines } = yield* readWindow(dialog.value)

		return Option.some({ window: dialog.value, lines, screenshot })
	})

const closeSendDialog = (pid: number) =>
	Effect.gen(function* () {
		const timing = yield* DriverTiming

		// Escape reaches the dialog's close handler, the same one as its close box, because the modal dialog is Studio's key window.
		yield* CuaDriver.use((driver) => driver.pressKey(pid, "escape"))

		return yield* waitFor(
			listWindows(pid).pipe(
				Effect.map((windows) =>
					Option.isNone(findSendDialog(windows)) ? Option.some(true) : Option.none(),
				),
			),
			timing.dialogWait,
		)
	})

const readyMapping = (view: DialogView) =>
	!isSyncing(view.lines) && showsPrinter(view.lines)
		? readMapping(view.lines, view.screenshot.png)
		: Option.none()

const notReady = (
	view: DialogView,
	wait: Duration.Duration,
): Effect.Effect<never, CommandError> => {
	if (!showsPrinter(view.lines))
		return printerRefused(
			`Studio's Send print job dialog does not show the printer ${printerName}`,
			`Pick ${printerName} in Studio, then prepare the print again`,
		)

	if (isSyncing(view.lines))
		return notConfirmed(
			`Studio was still synchronizing with the printer after ${seconds(wait)} seconds`,
		)

	return notConfirmed("Studio's Send print job dialog shows no filament mapping", {
		dialog: dialogText(view.lines),
	})
}

// Downloads the sliced file, loads it into Studio, and opens the Send print job dialog for the plate on talos. It stops there: nothing is sent until print-send.
export const preparePrint = (command: PrintPrepare) =>
	Effect.gen(function* () {
		const files = yield* PrintFiles
		const timing = yield* DriverTiming
		const prepared = yield* PreparedPrints
		const { pid, main, windows } = yield* studioWindows

		yield* refuseOpenDialogs(windows, main)

		const download = yield* files.download(command.fileUrl)
		const firstSliced = download.slicedPlates[0]

		if (!download.slicedPlates.includes(command.plate))
			return yield* badRequest(
				`The file has no sliced plate ${command.plate}. Its sliced plates are: ${download.slicedPlates.join(", ") || "none"}`,
				"Slice the plate and store the sliced file again",
			)

		// Studio selects the first sliced plate when it loads a file, and the dialog always prints the selected plate. Its plate picker is drawn on the 3D canvas, out of the driver's reach.
		if (firstSliced !== command.plate)
			return yield* badRequest(
				`Studio opens a file on its first sliced plate, ${firstSliced}, and the driver cannot pick plate ${command.plate}`,
				`Export plate ${command.plate} on its own with "Export plate sliced file"`,
			)

		yield* leavePlater(pid, main)
		yield* prepared.clear
		yield* files.openInStudio(download.path)

		const loaded = yield* waitFor(loadStep(pid, main), timing.loadWait)

		if (Option.isNone(loaded))
			return yield* notConfirmed(
				`Studio did not load the file within ${seconds(timing.loadWait)} seconds`,
			)

		yield* pressPrintPlate(pid, main, loaded.value)

		const ready = yield* waitFor(
			viewSendDialog(pid).pipe(
				Effect.map((view) =>
					Option.flatMap(view, (seen) =>
						Option.map(readyMapping(seen), (mapping) => ({ window: seen.window, mapping })),
					),
				),
			),
			timing.loadWait,
		)

		if (Option.isNone(ready)) {
			const last = yield* viewSendDialog(pid)

			if (Option.isNone(last))
				return yield* notConfirmed(
					"Studio did not open the Send print job dialog after Print plate",
				)

			yield* closeSendDialog(pid)

			return yield* notReady(last.value, timing.loadWait)
		}

		const prepareId = yield* IdGenerator.use((ids) => ids.next)

		yield* prepared.set({ prepareId, dialogWindowId: ready.value.window.window_id })

		return { mapping: Option.some(ready.value.mapping), prepareId: Option.some(prepareId) }
	})

// The prepared print named by prepareId, with its dialog still on screen. Anything else fails, and a dialog that is gone forgets the print.
const openPrepared = (prepareId: string) =>
	Effect.gen(function* () {
		const prepared = yield* PreparedPrints
		const current = yield* prepared.current
		const { pid } = yield* studioWindows

		if (Option.isNone(current) || current.value.prepareId !== prepareId)
			return yield* badRequest(
				`No prepared print ${prepareId}: it was sent, cancelled, or replaced by a newer print-prepare`,
				"Prepare the print again",
			)

		const view = yield* viewSendDialog(pid)

		if (Option.isNone(view) || view.value.window.window_id !== current.value.dialogWindowId) {
			yield* prepared.clear

			return yield* badRequest(
				"Studio's Send print job dialog is no longer open",
				"Prepare the print again",
			)
		}

		return { pid, view: view.value }
	})

type SendStep =
	| { readonly kind: "sent" }
	| { readonly kind: "failed"; readonly error: CommandError }

const preprintTitle = /^pre-printcheck$/u

// After Send, Studio may raise a "Pre-print check" with warnings. The owner has not seen those warnings, so the driver cancels it and reports them instead of confirming.
const sendStep = (pid: number, dialogWindowId: number) =>
	Effect.gen(function* () {
		const windows = yield* listWindows(pid)
		const preprint = windows.find(
			(window) => window.is_on_screen && preprintTitle.test(labelKey(window.title)),
		)

		if (preprint !== undefined) {
			const { lines } = yield* readWindow(preprint)

			yield* Option.match(findLine(lines, /^cancel$/u), {
				onNone: () => Effect.void,
				onSome: (line) => clickLine(pid, preprint, line),
			})

			return Option.some<SendStep>({
				kind: "failed",
				error: printerRefused(
					"Studio's pre-print check warned, so nothing was sent",
					"Read the warning in Studio and fix it, then send again",
					{ dialog: dialogText(lines) },
				),
			})
		}

		const dialog = findSendDialog(windows)

		if (Option.isNone(dialog) || dialog.value.window_id !== dialogWindowId)
			return Option.some<SendStep>({ kind: "sent" })

		const { lines } = yield* readWindow(dialog.value)

		return Option.map(
			sendFailed(lines),
			(reason): SendStep => ({
				kind: "failed",
				error: printerRefused(
					`Studio answered: ${reason}`,
					"Look at the printer and Studio, then prepare the print again",
				),
			}),
		)
	})

// Presses Send in the prepared dialog. Studio closes the dialog once the job reached the printer, so a closed dialog means sent.
export const sendPrint = (command: PrintSend) =>
	Effect.gen(function* () {
		const timing = yield* DriverTiming
		const prepared = yield* PreparedPrints
		const { pid, view } = yield* openPrepared(command.prepareId)

		if (!showsPrinter(view.lines))
			return yield* printerRefused(
				`Studio's Send print job dialog does not show the printer ${printerName}`,
				`Pick ${printerName} in Studio, then prepare the print again`,
			)

		const blocked = blockingStatus(view.lines)

		if (Option.isSome(blocked))
			return yield* printerRefused(
				`Studio cannot send: ${blocked.value}`,
				"Deal with what Studio says, then prepare the print again",
				{ dialog: dialogText(view.lines) },
			)

		const button = findSendButton(view.lines)

		if (Option.isNone(button))
			return yield* controlMissing(
				"The Send button cannot be found in Studio's Send print job dialog",
			)

		if (!sendEnabled(view.screenshot.png, button.value))
			return yield* printerRefused(
				"Studio shows Send greyed out",
				"Read the Send print job dialog in Studio for what it is missing",
				{ dialog: dialogText(view.lines) },
			)

		yield* clickLine(pid, view.window, button.value)

		const outcome = yield* waitFor(sendStep(pid, view.window.window_id), timing.sendWait)

		if (Option.isNone(outcome))
			return yield* notConfirmed(
				`Studio did not finish sending within ${seconds(timing.sendWait)} seconds`,
			)

		if (outcome.value.kind === "failed") return yield* outcome.value.error

		yield* prepared.clear

		return noResult
	})

// Closes the prepared dialog without sending anything.
export const cancelPrint = (command: PrintCancel) =>
	Effect.gen(function* () {
		const prepared = yield* PreparedPrints
		const { pid } = yield* openPrepared(command.prepareId)
		const closed = yield* closeSendDialog(pid)

		if (Option.isNone(closed))
			return yield* notConfirmed("Studio's Send print job dialog stayed open")

		yield* prepared.clear

		return noResult
	})
