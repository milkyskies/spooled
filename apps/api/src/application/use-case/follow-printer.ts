import { DateTime, Effect, Schedule, Stream } from "effect"
import type { FinishedPrint } from "../../domain/models/finished-print"
import { blankReading } from "../../domain/models/live-printer-status"
import type { PrinterEvent } from "../../domain/models/printer-report"
import {
	newPrintTracker,
	PrintChange,
	type PrintTracker,
	trackPrint,
} from "../../domain/services/print-tracker"
import { PrinterFeed } from "../../domain/services/printer-feed"
import { PrinterMonitor } from "../../domain/services/printer-monitor"
import { readingOf } from "../../domain/services/printer-reading"
import { applyTrayReport } from "./apply-tray-report"
import { recordFinishedPrint } from "./record-finished-print"
import { startQueuedPlate } from "./start-queued-plate"

// Doubles from one second and then stays at one minute.
const backoff = Schedule.min([Schedule.exponential("1 second"), Schedule.spaced("1 minute")])

// A failure is logged with the whole print, so it can be entered by hand, and the listener carries on.
const record = (print: FinishedPrint) =>
	recordFinishedPrint(print).pipe(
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

const act = PrintChange.$match({
	Started: ({ plateName }) => startQueued(plateName),
	Finished: ({ print }) => record(print),
})

const track = (tracker: PrintTracker, event: PrinterEvent) =>
	Effect.gen(function* () {
		const monitor = yield* PrinterMonitor
		const now = yield* DateTime.nowAsDate
		const [next, changes] = trackPrint(tracker, event, now)

		yield* monitor.publish(readingOf(next))

		return [next, changes] as const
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
		Stream.mapAccumEffect(() => newPrintTracker, track),
		// Recording downloads a file, and reports keep arriving while it does. Changes are still handled one at a time and in order, so a run is recorded before the next one takes a queue entry.
		Stream.buffer({ capacity: "unbounded" }),
		Stream.runForEach(act),
		// A listener that has stopped knows nothing about the printer any more.
		Effect.ensuring(goOffline),
	)
})
