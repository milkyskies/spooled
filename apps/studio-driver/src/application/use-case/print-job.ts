import { Clock, Data, Duration, Effect, Option, Order } from "effect"
import { type AxElement, findButton } from "../../domain/models/ax-element"
import type { PrintCancel, PrintPrepare, PrintSend, SlotMapping } from "../../domain/models/command"
import {
	BadRequest,
	badRequest,
	type CommandError,
	controlMissing,
	DialogOpen,
	dialogOpen,
	notConfirmed,
	printerRefused,
	studioMissing,
} from "../../domain/models/failure"
import {
	findOtherDialogs,
	findSendDialog,
	findToasts,
	groupingTitle,
	isLoadingWindow,
	pickMainWindow,
	type StudioWindow,
	sendDialogTitle,
} from "../../domain/models/studio-window"
import { IdGenerator, PreparedPrints } from "../../domain/repositories/command-store"
import { AppControls, type NamedWindow } from "../../domain/services/app-controls"
import { CuaDriver, type Screenshot } from "../../domain/services/cua-driver"
import { DriverTiming } from "../../domain/services/driver-timing"
import { isHarmless, isLoadFailure } from "../../domain/services/harmless-dialogs"
import { isDriverProject, OpenedProjects, projectName } from "../../domain/services/opened-project"
import { PrintFiles } from "../../domain/services/print-file"
import {
	canvasText,
	dialogText,
	findPrintLine,
	labelKey,
	printButtonLabels,
	SliceStatus,
	sliceStatus,
	type TextLine,
} from "../../domain/services/screen-text"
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
import { PrintsConfig } from "../../infrastructure/config"
import { clearHarmlessDialogs, closeHarmless } from "./clear-harmless"
import { readDialog, readPainted } from "./dialog-view"
import { missingStudio, pressDeviceTab, readElements, studioBundleId } from "./open-device-page"
import { clickLine, listWindows, readWindow, waitFor, waitGone } from "./studio-steps"

export type PrintResult = {
	readonly mapping: Option.Option<ReadonlyArray<SlotMapping>>
	readonly prepareId: Option.Option<string>
}

const noResult: PrintResult = { mapping: Option.none(), prepareId: Option.none() }

const findPrintButton = (elements: ReadonlyArray<AxElement>) =>
	Option.firstSomeOf(printButtonLabels.map((label) => findButton(elements, label)))

// The print button as the accessibility tree lists it, or as a screenshot shows it where Studio leaves it out of the tree.
type PrintButton = Data.TaggedEnum<{
	Listed: { readonly element: AxElement }
	Drawn: { readonly line: TextLine }
}>
const PrintButton = Data.taggedEnum<PrintButton>()

const showsPrintButton = (pid: number, main: StudioWindow) =>
	Effect.gen(function* () {
		const { printButton } = yield* StudioBackend

		if (printButton === "tree")
			return findPrintButton(yield* readElements(pid, main.window_id)).pipe(
				Option.map((element): PrintButton => PrintButton.Listed({ element })),
			)

		const { lines } = yield* readWindow(main)

		return findPrintLine(lines).pipe(Option.map((line): PrintButton => PrintButton.Drawn({ line })))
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

	// A record of an opened project is only good while that project is the one the window shows.
	yield* OpenedProjects.use((opened) => opened.syncTitle(main.value.title))

	return { pid: pid.value, main: main.value, windows }
})

// The Send print job dialog as the window list shows it on the Mac, or as a lookup by its title finds it on Linux.
type SendWindow = NamedWindow | StudioWindow

const isNamed = (window: SendWindow): window is NamedWindow => "mapped" in window

const asStudioWindow = (window: SendWindow): StudioWindow =>
	isNamed(window)
		? {
				window_id: window.window_id,
				title: window.title,
				layer: 0,
				is_on_screen: window.mapped && !window.hidden,
				bounds: window.bounds,
			}
		: window

const largestFirst = Order.mapInput(
	Order.flip(Order.Number),
	(window: NamedWindow) => window.bounds.width * window.bounds.height,
)

// On Linux the window list left the dialog out on 2026-12-05, so it is looked up by its title. Studio keeps an unmapped Send window between prints, which is never taken. listed saves the Mac a second window list.
const findSendWindow = (pid: number, listed?: ReadonlyArray<StudioWindow>) =>
	Effect.gen(function* () {
		const { sendDialogWindow } = yield* StudioBackend

		if (sendDialogWindow === "listed")
			return findSendDialog(listed ?? (yield* listWindows(pid))).pipe(
				Option.map((window): SendWindow => window),
			)

		const named = yield* AppControls.use((controls) => controls.namedWindows(pid, sendDialogTitle))

		return Option.fromNullishOr(
			named.filter((window) => window.mapped).toSorted(largestFirst)[0],
		).pipe(Option.map((window): SendWindow => window))
	})

// A dialog Studio already shows was put there by someone else, so the driver reads it and leaves it alone.
export const refuseOpenDialogs = (
	pid: number,
	listed: ReadonlyArray<StudioWindow>,
	main: StudioWindow,
) =>
	Effect.gen(function* () {
		// Harmless dialogs a stop left are closed first, so the list is read again when any went.
		const cleared = yield* clearHarmlessDialogs(pid, main)
		const windows = cleared.length > 0 ? yield* listWindows(pid) : listed
		const sendDialog = yield* findSendWindow(pid, windows)

		if (Option.isSome(sendDialog))
			return yield* dialogOpen(
				"Studio already shows the Send print job dialog",
				"",
				"Send or cancel that print first",
			)

		const other = findOtherDialogs(windows, main.window_id)[0]

		if (other === undefined) return

		const { lines } = yield* readDialog(pid, other)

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

const withMainTitle = (error: DialogOpen, mainTitle: string) =>
	new DialogOpen({
		message: error.message,
		retry: error.retry,
		fix: error.fix,
		detail: { ...error.detail, mainTitle },
	})

// Closes a load failure dialog and, after settle, the other one Studio shows after it, then fails. A dialog that will not close is left for the next command's clearing, which tries again.
const failLoad = (
	pid: number,
	dialog: StudioWindow,
	lines: ReadonlyArray<TextLine>,
	main: StudioWindow,
) =>
	Effect.gen(function* () {
		const timing = yield* DriverTiming
		const text = `${dialog.title} ${dialogText(lines)}`.trim()

		yield* closeHarmless(pid, dialog, lines).pipe(Effect.ignore)
		yield* Effect.sleep(timing.settle)
		yield* clearHarmlessDialogs(pid, main).pipe(Effect.ignore)

		return yield* new BadRequest({
			message: "Studio could not load the print file",
			retry: "after-fix",
			fix: "Make the print file again so that `bambu-studio --info` loads it, store it on the plate again, then send the command again",
			detail: { dialog: text },
		})
	})

// Answers one dialog Studio raises while it opens a file, on the Mac after --single-instance and on Linux after Open Project is clicked. The unsaved project prompt gets No when the open project is one the driver opened itself for a print, and Cancel plus a DialogOpen failure when it is anyone else's, so the owner's work is never thrown away. The driver never saves, and never ticks "Remember my choice.". "discarded" means No was clicked and the open goes on.
export const answerOpenDialog = (pid: number, dialog: StudioWindow, main: StudioWindow) =>
	Effect.gen(function* () {
		const { lines } = yield* readDialog(pid, dialog)
		const text = dialogText(lines)
		// Answers whether the button was there to click.
		const press = (pattern: RegExp) =>
			Option.match(findLine(lines, pattern), {
				onNone: () => Effect.succeed(false),
				onSome: (line) => clickLine(pid, dialog, line).pipe(Effect.as(true)),
			})

		// Studio could not read the file. The driver acknowledges the dialog, and the one that follows it, and fails: the file itself must be made again.
		if (isLoadFailure(dialog.title, text)) return yield* failLoad(pid, dialog, lines, main)

		// A dialog that only reports what already happened, such as a canceled task, is closed and the open goes on.
		if (isHarmless(dialog.title, text) && (yield* closeHarmless(pid, dialog, lines)))
			return "answered" as const

		if (/save$/iu.test(dialog.title) || /unsaved changes/iu.test(text)) {
			// Every setting of PrintsConfig has a default, so reading it cannot fail.
			const { printsPath } = yield* PrintsConfig.pipe(Effect.orDie)
			const records = yield* OpenedProjects.use((opened) => opened.all)
			const owned = records.some((record) =>
				isDriverProject(main.title, Option.some(record), printsPath),
			)
			const no = findLine(lines, /^no$/u)

			if (owned && Option.isSome(no)) {
				yield* clickLine(pid, dialog, no.value)
				yield* waitGone(pid, dialog)

				return "discarded" as const
			}

			const cancelled = yield* press(/^cancel$/u)

			return yield* withMainTitle(
				dialogOpen(
					owned
						? cancelled
							? "Studio's unsaved project prompt shows no No button, so the driver cancelled it"
							: "Studio's unsaved project prompt shows no No button, and the driver could not find Cancel either"
						: "Studio's open project has unsaved changes, and the driver does not throw work away",
					text,
					"Save or close the open project in Studio, then start the print again",
				),
				main.title,
			)
		}

		if (/^(customizedpreset|modifiedg-codes)$/u.test(labelKey(dialog.title))) {
			yield* press(/^ok$/u)

			return "answered" as const
		}

		yield* press(/^(ok|cancel|close|no)$/u)

		return yield* dialogOpen(
			`Studio answered while loading the file: ${dialog.title}`,
			`${dialog.title} ${text}`.trim(),
		)
	})

// Studio's "Loading..." window is progress, not a question: its Cancel aborts the load. The driver answers the dialogs beside it and waits for it to go.
const loadStep = (pid: number, main: StudioWindow) =>
	Effect.gen(function* () {
		const windows = findOtherDialogs(yield* listWindows(pid), main.window_id)
		const dialog = windows.find((window) => !isLoadingWindow(window))

		if (dialog !== undefined) {
			yield* answerOpenDialog(pid, dialog, main)

			return Option.none<PrintButton>()
		}

		if (windows.some(isLoadingWindow)) return Option.none<PrintButton>()

		return yield* showsPrintButton(pid, main)
	})

// After a load Studio may show an untitled toast, "Successfully synchronized Printer information", which closes by itself. The driver presses nothing in it, and never "Continue to sync filaments", and reads the plate once no toast has shown for settle.
const waitForSyncToast = (pid: number, main: StudioWindow) =>
	Effect.gen(function* () {
		const timing = yield* DriverTiming
		const started = yield* Clock.currentTimeMillis
		const limit = Duration.toMillis(timing.dialogWait) * 3
		let quietSince: number | undefined

		while (true) {
			const toasts = findToasts(yield* listWindows(pid), main.window_id)
			const now = yield* Clock.currentTimeMillis

			quietSince = toasts.length > 0 ? undefined : (quietSince ?? now)

			if (quietSince !== undefined && now - quietSince >= Duration.toMillis(timing.settle)) return

			if (now - started >= limit) return

			yield* Effect.sleep(timing.pollEvery)
		}
	})

const findGrouping = (windows: ReadonlyArray<StudioWindow>) =>
	Option.fromNullishOr(
		windows.find((window) => window.is_on_screen && window.title === groupingTitle),
	)

// Clicks OK in Filament grouping, which slices with the project's grouping, and touches nothing else in it. Without an OK it cancels, which slices nothing, and fails.
const answerGroupingDialog = (pid: number, dialog: StudioWindow) =>
	Effect.gen(function* () {
		const { lines } = yield* readWindow(dialog)
		const ok = findLine(lines, /^ok$/u)

		if (Option.isSome(ok)) return yield* clickLine(pid, dialog, ok.value)

		const cancel = findLine(lines, /^cancel$/u)

		if (Option.isSome(cancel)) yield* clickLine(pid, dialog, cancel.value)

		return yield* controlMissing("Studio's Filament grouping dialog shows no OK", {
			dialog: dialogText(lines),
		})
	})

const buttonWords =
	/^(ok|cancel|close|no|yes|confirm|continue|retry|apply|save|don'tsave|discard)$/u

// Any other titled window between Slice plate and Print plate is closed with Cancel, Close or No, or OK when OK is its only button, and fails the print.
const closeSliceDialog = (pid: number, dialog: StudioWindow) =>
	Effect.gen(function* () {
		const { lines } = yield* readWindow(dialog)
		const text = dialogText(lines)
		const onlyOk = lines.filter((line) => buttonWords.test(labelKey(line.text))).length === 1
		const answer = findLine(lines, /^cancel$/u).pipe(
			Option.orElse(() => findLine(lines, /^close$/u)),
			Option.orElse(() => findLine(lines, /^no$/u)),
			Option.orElse(() => (onlyOk ? findLine(lines, /^ok$/u) : Option.none())),
		)

		if (Option.isSome(answer)) yield* clickLine(pid, dialog, answer.value)

		return yield* dialogOpen(
			`Studio answered while slicing plate 1: ${dialog.title}`,
			`${dialog.title} ${text}`.trim(),
		)
	})

const sliceDialog = (windows: ReadonlyArray<StudioWindow>, main: StudioWindow) =>
	Option.fromNullishOr(
		findOtherDialogs(windows, main.window_id).find((window) => window.title !== groupingTitle),
	)

const drawnPrintButton = (lines: ReadonlyArray<TextLine>) =>
	Option.match(findPrintLine(lines), {
		onNone: () => controlMissing("Studio's Print plate cannot be found after slicing"),
		onSome: (line) => Effect.succeed<PrintButton>(PrintButton.Drawn({ line })),
	})

// After Slice plate: answers Filament grouping, then watches the plate until Print plate is green on two reads in a row, the plate stays ready to slice for sliceIdle, or sliceWait runs out.
const watchSlice = (pid: number, main: StudioWindow, clickedAt: number) =>
	Effect.gen(function* () {
		const timing = yield* DriverTiming
		const since = (start: number) => Clock.currentTimeMillis.pipe(Effect.map((now) => now - start))

		while (true) {
			const windows = yield* listWindows(pid)
			const other = sliceDialog(windows, main)

			if (Option.isSome(other)) return yield* closeSliceDialog(pid, other.value)

			const grouping = findGrouping(windows)

			if (Option.isSome(grouping)) {
				yield* answerGroupingDialog(pid, grouping.value)

				break
			}

			if ((yield* since(clickedAt)) >= Duration.toMillis(timing.dialogWait)) break

			yield* Effect.sleep(timing.pollEvery)
		}

		let idleSince: number | undefined
		let slicedReads = 0

		while (true) {
			const windows = yield* listWindows(pid)
			const other = sliceDialog(windows, main)

			if (Option.isSome(other)) return yield* closeSliceDialog(pid, other.value)

			if (Option.isSome(findGrouping(windows))) {
				idleSince = undefined
				slicedReads = 0
			} else {
				const { screenshot, lines } = yield* readWindow(main)
				const now = yield* Clock.currentTimeMillis
				const status = sliceStatus(lines, screenshot.png)

				if (SliceStatus.$is("Sliced")(status)) {
					idleSince = undefined
					slicedReads++

					if (slicedReads >= 2) return yield* drawnPrintButton(lines)
				} else if (SliceStatus.$is("Idle")(status)) {
					slicedReads = 0
					idleSince = idleSince ?? now

					if (now - idleSince >= Duration.toMillis(timing.sliceIdle))
						return yield* printerRefused(
							"Studio could not slice plate 1",
							"Look at the plate in Studio on ceres for why it does not slice, fix the project, and store the file again",
							{ canvas: canvasText(lines, screenshot.width, status.slice) },
						)
				} else {
					idleSince = undefined
					slicedReads = 0
				}
			}

			if ((yield* since(clickedAt)) >= Duration.toMillis(timing.sliceWait))
				return yield* notConfirmed(
					`Studio did not finish slicing plate 1 within ${seconds(timing.sliceWait)} seconds`,
				)

			yield* Effect.sleep(timing.pollEvery)
		}
	})

// Studio opens a file that holds its meshes on Prepare, unsliced. A sliced plate goes on to Print plate; an unsliced plate 1 is sliced with the project's own settings first.
const sliceIfNeeded = (pid: number, main: StudioWindow, command: PrintPrepare) =>
	Effect.gen(function* () {
		const { screenshot, lines } = yield* readWindow(main)
		const status = sliceStatus(lines, screenshot.png)

		if (SliceStatus.$is("Sliced")(status)) return yield* drawnPrintButton(lines)

		if (SliceStatus.$is("Unknown")(status))
			return yield* controlMissing(
				"Studio shows neither Print plate nor Slice plate after loading the file",
				{ dialog: dialogText(lines) },
			)

		if (SliceStatus.$is("Slicing")(status))
			return yield* notConfirmed("Studio shows plate 1 neither sliced nor ready to slice", {
				dialog: dialogText(lines),
			})

		const slice = status.slice

		if (labelKey(slice.text) !== "sliceplate")
			return yield* badRequest(
				`Studio's slice button is set to "${slice.text.trim()}"`,
				"Switch Studio's slice button back to Slice plate",
			)

		if (command.plate !== 1)
			return yield* badRequest(
				`Studio opened plate 1 unsliced and the driver cannot pick plate ${command.plate}`,
				`Export plate ${command.plate} on its own with "Export plate sliced file"`,
			)

		yield* clickLine(pid, main, slice)

		return yield* watchSlice(pid, main, yield* Clock.currentTimeMillis)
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

// A capture of the dialog that is flat is not read: OCR of a black window reads nothing, which would look like a dialog with no mapping. The Mac never sees one flat.
type SendView = Data.TaggedEnum<{
	Flat: { readonly window: SendWindow }
	Painted: {
		readonly window: SendWindow
		readonly lines: ReadonlyArray<TextLine>
		readonly screenshot: Screenshot
	}
}>
const SendView = Data.taggedEnum<SendView>()

type PaintedView = Data.TaggedEnum.Value<SendView, "Painted">

const viewSendDialog = (pid: number) =>
	Effect.gen(function* () {
		const window = yield* findSendWindow(pid)

		if (Option.isNone(window)) return Option.none<SendView>()

		const read = yield* readPainted(window.value.window_id)

		if (Option.isNone(read)) return Option.some(SendView.Flat({ window: window.value }))

		return Option.some(SendView.Painted({ window: window.value, ...read.value }))
	})

const closeSendDialog = (pid: number, dialog: SendWindow) =>
	Effect.gen(function* () {
		const timing = yield* DriverTiming
		const { sendDialogWindow } = yield* StudioBackend

		// On Linux the dialog ignores Escape, so the window manager's close box closes it, and no key goes to Studio.
		if (sendDialogWindow === "named")
			yield* AppControls.use((controls) => controls.closeBox(pid, dialog.window_id))
		// Escape reaches the dialog's close handler, the same one as its close box. On the Mac the modal dialog is already the key window.
		else yield* CuaDriver.use((driver) => driver.pressKey(pid, "escape", dialog.window_id))

		return yield* waitFor(
			findSendWindow(pid).pipe(
				Effect.map((window) => (Option.isNone(window) ? Option.some(true) : Option.none())),
			),
			timing.dialogWait,
		)
	})

const revealSendDialog = (pid: number, window: SendWindow) =>
	AppControls.use((controls) => controls.revealWindow(pid, window.window_id))

// What a blank dialog's failure carries, so the next miss shows how the window looked to X.
const sendWindowDetail = (window: SendWindow) =>
	JSON.stringify(
		isNamed(window)
			? {
					window_id: window.window_id,
					mapped: window.mapped,
					hidden: window.hidden,
					listed: window.listed,
				}
			: { window_id: window.window_id, mapped: window.is_on_screen, hidden: false, listed: true },
	)

const blankDialog = (window: SendWindow, flatFor: Duration.Duration) =>
	notConfirmed(
		`Studio's Send print job dialog stayed blank for ${seconds(flatFor)} seconds after the driver raised it`,
		{ sendWindow: sendWindowDetail(window) },
	)

// Every window the window list holds, as title#id on|off, for a dialog the driver never saw.
const windowsDetail = (pid: number) =>
	listWindows(pid).pipe(
		Effect.map((windows) =>
			windows
				.map(
					(window) => `${window.title}#${window.window_id} ${window.is_on_screen ? "on" : "off"}`,
				)
				.join(", "),
		),
	)

// Raises a black dialog at most once per settle until it paints, for up to paintWait. It clicks nothing in it and presses no key.
const wakeSendDialog = (pid: number, window: SendWindow) =>
	Effect.gen(function* () {
		const timing = yield* DriverTiming
		const started = yield* Clock.currentTimeMillis
		let revealedAt: number | undefined

		while (true) {
			const now = yield* Clock.currentTimeMillis

			if (revealedAt === undefined || now - revealedAt >= Duration.toMillis(timing.settle)) {
				yield* revealSendDialog(pid, window)
				revealedAt = now
			}

			yield* Effect.sleep(timing.pollEvery)

			const view = yield* viewSendDialog(pid)

			if (Option.isNone(view) || view.value.window.window_id !== window.window_id)
				return Option.none<PaintedView>()

			if (SendView.$is("Painted")(view.value)) return Option.some(view.value)

			if ((yield* Clock.currentTimeMillis) - started >= Duration.toMillis(timing.paintWait))
				return yield* blankDialog(window, timing.paintWait)
		}
	})

type SendWait = Data.TaggedEnum<{
	Ready: { readonly window: SendWindow; readonly mapping: ReadonlyArray<SlotMapping> }
	Blank: { readonly window: SendWindow; readonly flatFor: Duration.Duration }
	NotReady: { readonly view: PaintedView }
	Missing: Record<never, never>
}>
const SendWait = Data.taggedEnum<SendWait>()

// After Print plate: reads the dialog until it shows a mapping, within loadWait. A flat dialog is raised at once and then at most once per settle, and given paintWait from its first flat capture to paint.
const waitForSendDialog = (pid: number) =>
	Effect.gen(function* () {
		const timing = yield* DriverTiming
		const started = yield* Clock.currentTimeMillis
		let firstFlat: number | undefined
		let revealedAt: number | undefined

		while (true) {
			const view = yield* viewSendDialog(pid)
			const now = yield* Clock.currentTimeMillis

			if (Option.isSome(view) && SendView.$is("Painted")(view.value)) {
				const mapping = readyMapping(view.value)

				if (Option.isSome(mapping))
					return SendWait.Ready({ window: view.value.window, mapping: mapping.value })
			}

			if (Option.isSome(view) && SendView.$is("Flat")(view.value)) {
				firstFlat = firstFlat ?? now

				if (now - firstFlat >= Duration.toMillis(timing.paintWait))
					return SendWait.Blank({ window: view.value.window, flatFor: timing.paintWait })

				if (revealedAt === undefined || now - revealedAt >= Duration.toMillis(timing.settle)) {
					yield* revealSendDialog(pid, view.value.window)
					revealedAt = now
				}
			}

			if (now - started >= Duration.toMillis(timing.loadWait)) break

			yield* Effect.sleep(timing.pollEvery)
		}

		// loadWait ran out: one last look decides how the print fails.
		const last = yield* viewSendDialog(pid)
		const now = yield* Clock.currentTimeMillis

		if (Option.isNone(last)) return SendWait.Missing()

		return SendView.$match(last.value, {
			Flat: ({ window }) =>
				SendWait.Blank({ window, flatFor: Duration.millis(now - (firstFlat ?? now)) }),
			Painted: (view) => SendWait.NotReady({ view }),
		})
	})

const readyMapping = (view: PaintedView) =>
	!isSyncing(view.lines) && showsPrinter(view.lines)
		? readMapping(view.lines, view.screenshot.png)
		: Option.none()

const notReady = (
	view: PaintedView,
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

		yield* refuseOpenDialogs(pid, windows, main)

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
		// Recorded before the file is handed over, because Studio asks about the project it replaces as soon as Open Project is clicked.
		yield* OpenedProjects.use((opened) =>
			opened.record({
				project: projectName(download.path),
				path: download.path,
				openedAt: new Date().toISOString(),
			}),
		)
		yield* files.openInStudio(download.path)

		const loaded = yield* waitFor(loadStep(pid, main), timing.loadWait)

		if (Option.isNone(loaded))
			return yield* notConfirmed(
				`Studio did not load the file within ${seconds(timing.loadWait)} seconds`,
			)

		yield* waitForSyncToast(pid, main)

		const { slicesUnslicedPlate } = yield* StudioBackend
		const button = slicesUnslicedPlate ? yield* sliceIfNeeded(pid, main, command) : loaded.value

		yield* pressPrintPlate(pid, main, button)

		const outcome = yield* waitForSendDialog(pid)

		if (SendWait.$is("Missing")(outcome))
			return yield* notConfirmed(
				"Studio did not open the Send print job dialog after Print plate",
				{
					windows: yield* windowsDetail(pid),
				},
			)

		if (SendWait.$is("Blank")(outcome)) {
			yield* closeSendDialog(pid, outcome.window)

			return yield* blankDialog(outcome.window, outcome.flatFor)
		}

		if (SendWait.$is("NotReady")(outcome)) {
			yield* closeSendDialog(pid, outcome.view.window)

			return yield* notReady(outcome.view, timing.loadWait)
		}

		const ready = outcome
		const prepareId = yield* IdGenerator.use((ids) => ids.next)

		yield* prepared.set({ prepareId, dialogWindowId: ready.window.window_id })

		return { mapping: Option.some(ready.mapping), prepareId: Option.some(prepareId) }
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

// print-send reads the dialog, so a black one is woken first, as print-prepare wakes it.
const openPainted = (prepareId: string) =>
	Effect.gen(function* () {
		const { pid, view } = yield* openPrepared(prepareId)

		if (SendView.$is("Painted")(view)) return { pid, view }

		const painted = yield* wakeSendDialog(pid, view.window)

		if (Option.isNone(painted)) {
			yield* PreparedPrints.use((prepared) => prepared.clear)

			return yield* badRequest(
				"Studio's Send print job dialog is no longer open",
				"Prepare the print again",
			)
		}

		return { pid, view: painted.value }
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

		const dialog = yield* findSendWindow(pid, windows)

		if (Option.isNone(dialog) || dialog.value.window_id !== dialogWindowId)
			return Option.some<SendStep>({ kind: "sent" })

		const { lines } = yield* readWindow(asStudioWindow(dialog.value))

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
		const { pid, view } = yield* openPainted(command.prepareId)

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

		yield* clickLine(pid, asStudioWindow(view.window), button.value)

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
		const { pid, view } = yield* openPrepared(command.prepareId)
		const closed = yield* closeSendDialog(pid, view.window)

		if (Option.isNone(closed))
			return yield* notConfirmed("Studio's Send print job dialog stayed open")

		yield* prepared.clear

		return noResult
	})
