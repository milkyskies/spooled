import { DateTime, Effect, Option } from "effect"
import { type DriverFailure, driverCrashed, notConfirmed } from "../../domain/models/driver-failure"
import { PrintStart, PrintStartRefused } from "../../domain/models/print-start"
import { PrinterControlNotSetUp } from "../../domain/models/printer-command"
import { PlateClearanceRepository } from "../../domain/repositories/plate-clearance-repository"
import { FileLinks } from "../../domain/services/file-links"
import { IdGenerator } from "../../domain/services/id-generator"
import {
	type FileToStart,
	mappingMismatches,
	type RunToStart,
	startRefusal,
} from "../../domain/services/print-start-checks"
import { PrintStarts } from "../../domain/services/print-starts"
import {
	type DriverCommand,
	DriverProgress,
	PrinterControl,
} from "../../domain/services/printer-control"
import { PrinterMonitor } from "../../domain/services/printer-monitor"
import { forkNoted, recordDriverFailure } from "./failure-log"
import { runOnDriver } from "./run-on-driver"
import { commandWindow, notThrough } from "./send-printer-command"

// Studio downloads the file, opens it, and may slice the plate, which takes longer than a button press. The driver's own limit for a print-prepare is 8 minutes, so this is longer.
export const prepareWindow = "9 minutes"

// A start that no report shows running in this time after Send is given up, so the owner can try again.
export const startWindow = "60 seconds"

export const didNotStart = "The printer did not start"

export const slotsDiffer = "Studio's slots differ from spooled's"

// After Send the job may already be on the printer, so a start that no report confirmed must not be repeated blindly.
export const readPrinterFirst =
	"The job may have reached the printer. Read the printer's state in spooled before starting the run again"

const didNotStartFailure = notConfirmed(didNotStart, "never", readPrinterFirst).failure

const fail = (
	id: string,
	command: DriverCommand,
	failure: DriverFailure,
	mismatches: ReadonlyArray<string> = [],
) =>
	Effect.gen(function* () {
		const starts = yield* PrintStarts
		const settledAt = yield* DateTime.nowAsDate

		yield* recordDriverFailure(command, failure)

		yield* starts.update(
			id,
			(current) =>
				new PrintStart({
					...current,
					state: "failed",
					error: Option.some(failure),
					mismatches,
					settledAt: Option.some(settledAt),
				}),
		)
	})

const prepare = (start: PrintStart, file: FileToStart) =>
	Effect.gen(function* () {
		const links = yield* FileLinks
		const fileUrl = yield* links.sign(file.id, start.plateName)

		return yield* runOnDriver({ kind: "print-prepare", fileUrl, plate: file.plate }).pipe(
			Effect.timeoutOption(prepareWindow),
		)
	}).pipe(Effect.annotateLogs({ start: start.id }))

// A cancel that fails leaves the dialog open with nothing sent, which the owner closes in Studio.
const cancel = (prepareId: string) =>
	runOnDriver({ kind: "print-cancel", prepareId }).pipe(
		Effect.timeoutOption(commandWindow),
		Effect.tapCause((cause) => Effect.logWarning("could not close Studio's Send dialog", cause)),
		Effect.ignore,
	)

const awaitPrinter = (id: string, send: DriverCommand) =>
	Effect.gen(function* () {
		const starts = yield* PrintStarts

		yield* starts.update(id, (current) => new PrintStart({ ...current, state: "starting" }))
		yield* Effect.sleep(startWindow)
		yield* fail(id, send, didNotStartFailure)
	})

// Opens the file in Studio, checks the Send dialog's slots against spooled's, and presses Send only when they agree.
const carryOut = (start: PrintStart, run: RunToStart, file: FileToStart) =>
	Effect.gen(function* () {
		const prepareCommand: DriverCommand = { kind: "print-prepare", fileUrl: "", plate: file.plate }
		const prepared = yield* prepare(start, file).pipe(
			Effect.catchTag("DriverFailed", ({ failure }) =>
				fail(start.id, prepareCommand, failure).pipe(Effect.as(Option.none())),
			),
		)

		if (Option.isNone(prepared))
			return yield* fail(
				start.id,
				prepareCommand,
				notConfirmed(
					"Studio did not open the print in time",
					"safe",
					"Look at Studio's window, close any dialog it shows, and start the run again",
				).failure,
			)

		const progress = prepared.value

		if (progress._tag === "Failed") return yield* fail(start.id, prepareCommand, progress.failure)

		if (progress._tag !== "Prepared")
			return yield* fail(
				start.id,
				prepareCommand,
				driverCrashed("The Studio driver did not say which slots Studio chose", {
					answer: progress._tag,
				}).failure,
			)

		const mismatches = mappingMismatches(run.expected, progress.mapping)

		if (mismatches.length > 0) {
			yield* cancel(progress.prepareId)

			return yield* fail(
				start.id,
				prepareCommand,
				{
					kind: "SlotsDiffer",
					message: slotsDiffer,
					retry: "after-fix",
					fix: "Load the spools spooled expects, or tell spooled which spool each slot holds, then start the run again",
					detail: { mismatches: mismatches.join("; ") },
				},
				mismatches,
			)
		}

		const sendCommand: DriverCommand = { kind: "print-send", prepareId: progress.prepareId }
		const sentAt = yield* DateTime.nowAsDate

		// Recorded first, so a run the printer reports soon after is known to be this start's, even if Send never answers.
		yield* (yield* PrintStarts).update(
			start.id,
			(current) => new PrintStart({ ...current, sentAt: Option.some(sentAt) }),
		)

		const sent = yield* runOnDriver(sendCommand).pipe(
			Effect.timeoutOption(commandWindow),
			Effect.catchTag("DriverFailed", ({ failure }) =>
				Effect.succeed(Option.some(DriverProgress.Failed({ failure }))),
			),
		)

		if (Option.isNone(sent))
			return yield* fail(
				start.id,
				sendCommand,
				notConfirmed(notThrough, "never", readPrinterFirst).failure,
			)

		if (sent.value._tag === "Failed") return yield* fail(start.id, sendCommand, sent.value.failure)

		yield* awaitPrinter(start.id, sendCommand)
	})

// Starts a queued run through Bambu Studio. The owner's Start and the assistants' tool both come here, so both pass the same checks.
export const startPrint = (run: RunToStart) =>
	Effect.gen(function* () {
		const control = yield* PrinterControl
		const links = yield* FileLinks
		const monitor = yield* PrinterMonitor
		const clearances = yield* PlateClearanceRepository
		const starts = yield* PrintStarts
		const ids = yield* IdGenerator

		if (!control.setUp) return yield* new PrinterControlNotSetUp()

		if (!links.setUp) {
			return yield* new PrintStartRefused({
				reason: "spooled does not know its own address, so Studio cannot fetch the file",
			})
		}

		const refusal = startRefusal(run, yield* monitor.latest, yield* clearances.current())

		if (Option.isSome(refusal)) return yield* new PrintStartRefused({ reason: refusal.value })

		const checked = Option.all({ plateName: run.plateName, file: run.file })

		if (Option.isNone(checked)) {
			return yield* new PrintStartRefused({ reason: "spooled has no file for this plate" })
		}

		const start = new PrintStart({
			id: yield* ids.nextId(),
			queueEntryId: run.queueEntryId,
			plateName: checked.value.plateName,
			state: "preparing",
			error: Option.none(),
			mismatches: [],
			requestedAt: yield* DateTime.nowAsDate,
			settledAt: Option.none(),
			sentAt: Option.none(),
			runFirstSeenAt: Option.none(),
		})

		if (!(yield* starts.begin(start))) {
			return yield* new PrintStartRefused({ reason: "A start is already in progress" })
		}

		yield* carryOut(start, run, checked.value.file).pipe(
			forkNoted("driver", "carry out a print start"),
		)

		return start
	}).pipe(Effect.withSpan("startPrint", { attributes: { "queue_entry.id": run.queueEntryId } }))
