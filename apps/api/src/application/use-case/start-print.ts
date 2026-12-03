import { DateTime, Effect, Option, Schedule } from "effect"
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
import { type DriverCommand, PrinterControl } from "../../domain/services/printer-control"
import { PrinterMonitor } from "../../domain/services/printer-monitor"
import { commandWindow, notThrough } from "./send-printer-command"

// Studio downloads the file, opens it and slices nothing, which takes longer than a button press.
export const prepareWindow = "3 minutes"

// A start that no report shows running in this time after Send is given up, so the owner can try again.
export const startWindow = "60 seconds"

export const didNotStart = "The printer did not start"

export const slotsDiffer = "Studio's slots differ from spooled's"

const driverPoll = "1 second"

// A check that cannot reach the driver is tried again until the caller's time runs out.
const runOnDriver = (command: DriverCommand) =>
	Effect.gen(function* () {
		const control = yield* PrinterControl
		const id = yield* control.send(command)

		return yield* control.progress(id).pipe(
			Effect.retry(Schedule.spaced(driverPoll)),
			Effect.repeat({
				schedule: Schedule.spaced(driverPoll),
				while: (reached) => reached._tag === "Running",
			}),
		)
	})

const fail = (id: string, reason: string, mismatches: ReadonlyArray<string> = []) =>
	Effect.gen(function* () {
		const starts = yield* PrintStarts
		const settledAt = yield* DateTime.nowAsDate

		yield* starts.update(
			id,
			(current) =>
				new PrintStart({
					...current,
					state: "failed",
					reason: Option.some(reason),
					mismatches,
					settledAt: Option.some(settledAt),
				}),
		)
	})

const prepare = (start: PrintStart, file: FileToStart) =>
	Effect.gen(function* () {
		const links = yield* FileLinks
		const fileUrl = yield* links.sign(file.id)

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

const awaitPrinter = (id: string) =>
	Effect.gen(function* () {
		const starts = yield* PrintStarts

		yield* starts.update(id, (current) => new PrintStart({ ...current, state: "starting" }))
		yield* Effect.sleep(startWindow)
		yield* fail(id, didNotStart)
	})

// Opens the file in Studio, checks the Send dialog's slots against spooled's, and presses Send only when they agree.
const carryOut = (start: PrintStart, run: RunToStart, file: FileToStart) =>
	Effect.gen(function* () {
		const prepared = yield* prepare(start, file)

		if (Option.isNone(prepared))
			return yield* fail(start.id, "Studio did not open the print in time")

		const progress = prepared.value

		if (progress._tag === "Failed") return yield* fail(start.id, progress.reason)

		if (progress._tag !== "Prepared") {
			return yield* fail(start.id, "The Studio driver did not say which slots Studio chose")
		}

		const mismatches = mappingMismatches(run.expected, progress.mapping)

		if (mismatches.length > 0) {
			yield* cancel(progress.prepareId)

			return yield* fail(start.id, slotsDiffer, mismatches)
		}

		const sent = yield* runOnDriver({ kind: "print-send", prepareId: progress.prepareId }).pipe(
			Effect.timeoutOption(commandWindow),
		)

		if (Option.isNone(sent)) return yield* fail(start.id, notThrough)

		if (sent.value._tag === "Failed") return yield* fail(start.id, sent.value.reason)

		yield* awaitPrinter(start.id)
	}).pipe(Effect.catchTag("ControlRefused", ({ reason }) => fail(start.id, reason)))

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
			reason: Option.none(),
			mismatches: [],
			requestedAt: yield* DateTime.nowAsDate,
			settledAt: Option.none(),
		})

		if (!(yield* starts.begin(start))) {
			return yield* new PrintStartRefused({ reason: "A start is already in progress" })
		}

		yield* Effect.forkDetach(carryOut(start, run, checked.value.file))

		return start
	}).pipe(Effect.withSpan("startPrint", { attributes: { "queue_entry.id": run.queueEntryId } }))
