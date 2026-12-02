import { DateTime, Effect, Option, Schedule, Stream } from "effect"
import type { FinishedPrint } from "../../domain/models/finished-print"
import { blankReading } from "../../domain/models/live-printer-status"
import { distrusted } from "../../domain/models/plate-at-start"
import type { PrintSetup } from "../../domain/models/print-setup"
import type { PrinterEvent } from "../../domain/models/printer-report"
import type { RunStart } from "../../domain/models/run-start"
import { completeSetup, printSetup, unknownSetup } from "../../domain/services/current-setup"
import {
	newPrintTracker,
	PrintChange,
	type PrintTracker,
	rememberPlate,
	trackPrint,
} from "../../domain/services/print-tracker"
import { PrinterFeed } from "../../domain/services/printer-feed"
import { PrinterMonitor } from "../../domain/services/printer-monitor"
import { readingOf } from "../../domain/services/printer-reading"
import { applyFittedReport } from "./apply-fitted-report"
import { applyTrayReport } from "./apply-tray-report"
import { linkPrintedCodes } from "./link-printed-codes"
import { readFitted } from "./read-fitted"
import { readPlateAtStart } from "./read-plate-at-start"
import { recordFinishedPrint } from "./record-finished-print"
import { startQueuedPlate } from "./start-queued-plate"

// Doubles from one second and then stays at one minute.
const backoff = Schedule.min([Schedule.exponential("1 second"), Schedule.spaced("1 minute")])

// A failure is logged with the whole print, so it can be entered by hand, and the listener carries on.
const record = (print: FinishedPrint, setup: PrintSetup) =>
	recordFinishedPrint(print, setup).pipe(
		Effect.retry({ schedule: backoff, times: 10 }),
		Effect.flatMap((job) =>
			Effect.logInfo("recorded a finished print").pipe(
				Effect.annotateLogs({ printJobId: job.id, needsReview: job.needsReview }),
			),
		),
		Effect.catchCause((cause) =>
			Effect.logError("could not record a finished print", cause).pipe(
				Effect.annotateLogs({ print: JSON.stringify(print) }),
			),
		),
	)

// A failure is only logged, so the entry stays queued until the run is recorded or someone moves it.
const startQueued = (plateName: string) =>
	startQueuedPlate(plateName).pipe(
		Effect.retry({ schedule: backoff, times: 10 }),
		Effect.catchCause((cause) =>
			Effect.logError("could not move the queue entry to printing", cause).pipe(
				Effect.annotateLogs({ plate: plateName }),
			),
		),
	)

type ChangeWithSetup = { readonly change: PrintChange; readonly setup: PrintSetup }

const act = ({ change, setup }: ChangeWithSetup) =>
	PrintChange.$match(change, {
		Started: ({ plateName }) => startQueued(plateName),
		// Handled as the report arrives, before a later one can change what is fitted.
		FirstLayer: () => Effect.void,
		Finished: ({ print }) => record(print, setup),
	})

// A print whose setup cannot be read is recorded without one.
const readSetup = readFitted.pipe(
	Effect.map(printSetup),
	Effect.catchCause((cause) =>
		Effect.logError("could not read what is fitted", cause).pipe(Effect.as(unknownSetup)),
	),
)

// A failure is only logged. The next print with the same choice saves the code.
const linkCodes = (setup: PrintSetup) =>
	linkPrintedCodes.pipe(
		Effect.map((linked) => completeSetup(setup, linked)),
		Effect.catchCause((cause) =>
			Effect.logError("could not save the printer's codes", cause).pipe(Effect.as(setup)),
		),
	)

// A plate that cannot be read is never charged from.
const readPlate = (plateName: string, start: RunStart) =>
	readPlateAtStart(plateName, start).pipe(
		Effect.catchCause((cause) =>
			Effect.logError("could not read the plate of the print", cause).pipe(
				Effect.annotateLogs({ plate: plateName }),
				Effect.as(distrusted("spooled could not read the plate when the print started")),
			),
		),
	)

// The plate is read as its start is reported, ahead of the changes still waiting to be handled.
const rememberStartedPlates = (tracker: PrintTracker, changes: ReadonlyArray<PrintChange>) =>
	Effect.reduce(
		changes.filter(PrintChange.$is("Started")),
		() => tracker,
		(held, { plateName, start }) =>
			readPlate(plateName, start).pipe(Effect.map((plate) => rememberPlate(held, plate))),
	)

type Followed = { readonly tracker: PrintTracker; readonly setup: PrintSetup }

const startsRun = (before: PrintTracker, after: PrintTracker) =>
	Option.isSome(after.run) &&
	!Option.exists(before.run, ({ firstSeenAt }) =>
		Option.exists(after.run, (run) => run.firstSeenAt === firstSeenAt),
	)

// The setup is read once, as the run appears, so a nozzle changed after the print is not charged to it. The first layer only fills in an item that the read could not trust.
const track = ({ tracker, setup }: Followed, event: PrinterEvent) =>
	Effect.gen(function* () {
		const monitor = yield* PrinterMonitor
		const now = yield* DateTime.nowAsDate
		const [next, changes] = trackPrint(tracker, event, now)
		const startSetup = startsRun(tracker, next) ? yield* readSetup : setup
		const runSetup = changes.some(PrintChange.$is("FirstLayer"))
			? yield* linkCodes(startSetup)
			: startSetup
		const remembered = yield* rememberStartedPlates(next, changes)

		yield* monitor.publish(readingOf(remembered))

		return [
			{ tracker: remembered, setup: runSetup },
			changes.map((change) => ({ change, setup: runSetup })),
		] as const
	})

// The last report's time stays, so a reader can tell how long the printer has been out of reach.
const goOffline = Effect.gen(function* () {
	const monitor = yield* PrinterMonitor
	const { updatedAt } = yield* monitor.latest

	yield* monitor.publish(blankReading({ connected: false, state: "offline", updatedAt }))
})

// A failure is only logged. The stored slots keep their old values, so the next report that describes the tray tries again.
const updateSlots = (event: PrinterEvent) => {
	if (event._tag !== "Reported" || event.ams === undefined) return Effect.void

	return applyTrayReport(event.ams).pipe(
		Effect.catchCause((cause) => Effect.logError("could not update the printer slots", cause)),
	)
}

const updateFitted = (event: PrinterEvent) => {
	if (event._tag !== "Reported" || event.fitted === undefined) return Effect.void

	return applyFittedReport(event.fitted).pipe(
		Effect.catchCause((cause) => Effect.logError("could not update what is fitted", cause)),
	)
}

// Runs until interrupted, reconnecting whenever the printer is unreachable.
export const followPrinter = Effect.gen(function* () {
	const feed = yield* PrinterFeed

	yield* feed.events.pipe(
		Stream.tapError((error) =>
			Effect.logWarning("lost the printer connection").pipe(
				Effect.annotateLogs({ reason: error.reason }),
				Effect.andThen(goOffline),
			),
		),
		// The tracker sits after the retry, so it remembers a running print across reconnects.
		Stream.retry(backoff),
		Stream.tap(updateSlots),
		Stream.tap(updateFitted),
		Stream.mapAccumEffect(
			(): Followed => ({ tracker: newPrintTracker, setup: unknownSetup }),
			track,
		),
		// Recording downloads a file, and reports keep arriving while it does. Changes are still handled one at a time and in order, so a run is recorded before the next one takes a queue entry.
		Stream.buffer({ capacity: "unbounded" }),
		Stream.runForEach(act),
		// A listener that has stopped knows nothing about the printer any more.
		Effect.ensuring(goOffline),
	)
})
