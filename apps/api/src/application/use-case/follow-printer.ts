import { DateTime, Effect, Schedule, Stream } from "effect"
import type { FinishedPrint } from "../../domain/models/finished-print"
import type { PrinterEvent } from "../../domain/models/printer-report"
import { newPrintTracker, trackPrint } from "../../domain/services/print-tracker"
import { PrinterFeed } from "../../domain/services/printer-feed"
import { applyTrayReport } from "./apply-tray-report"
import { recordFinishedPrint } from "./record-finished-print"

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
			),
		),
		// The tracker sits after the retry, so it remembers a running print across reconnects.
		Stream.retry(backoff),
		Stream.tap(updateSlots),
		Stream.mapEffect((event) => DateTime.nowAsDate.pipe(Effect.map((now) => ({ event, now })))),
		Stream.mapAccum(
			() => newPrintTracker,
			(tracker, { event, now }) => trackPrint(tracker, event, now),
		),
		// Recording downloads a file, and reports keep arriving while it does.
		Stream.buffer({ capacity: "unbounded" }),
		Stream.runForEach(record),
	)
})
