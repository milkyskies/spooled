import { Cause, DateTime, Duration, Effect, Option } from "effect"
import { type EndedRun, PrintEnd, type RunningPrint } from "../../domain/models/running-print"
import { RunningPrintRepository } from "../../domain/repositories/running-print-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { mergeSlots } from "../../domain/services/merge-slots"
import { waitAfterAttempt } from "../../domain/services/settle-schedule"
import { alertDueUpkeep } from "./alert-due-upkeep"
import { completePrintAlert } from "./alert-print-end"
import { askAboutPrint } from "./ask-about-print"
import { type ReportedPrint, recordReportedPrint } from "./record-print-job"
import { reportOfFinishedPrint, reportOfUnseenEnd, reportOfUnsettledPrint } from "./report-of-print"
import { startQueuedPlate } from "./start-queued-plate"

// The job is stored, its question asked, its alert completed and the running print removed in one transaction, so a print is recorded once.
const store = (print: RunningPrint, report: ReportedPrint) =>
	Effect.gen(function* () {
		const running = yield* RunningPrintRepository
		const transactor = yield* Transactor
		const job = yield* transactor.run(
			recordReportedPrint(report).pipe(
				Effect.tap(() => running.remove(print.run.firstSeenAt)),
				Effect.tap((recorded) =>
					askAboutPrint(recorded.id).pipe(
						Effect.flatMap((token) => completePrintAlert(print.run.printerJobId, recorded, token)),
					),
				),
				Effect.tap(alertDueUpkeep),
			),
		)

		yield* Effect.logInfo("recorded a print").pipe(
			Effect.annotateLogs({ printJobId: job.id, needsReview: job.needsReview }),
		)
	})

const reportOf = (print: RunningPrint, ended: EndedRun) =>
	PrintEnd.match(ended.end, {
		Seen: ({ print: finished }) =>
			reportOfFinishedPrint(finished, print.setup, mergeSlots(print.startSlots, ended.slots)),
		NotSeen: () => Effect.succeed(reportOfUnseenEnd(print.run, print.setup)),
	})

// What can still be stored of a print once its retries have run out.
const lastReportOf = (print: RunningPrint, ended: EndedRun, reason: string) =>
	PrintEnd.match(ended.end, {
		Seen: ({ print: finished }) => reportOfUnsettledPrint(finished, print.setup, reason),
		NotSeen: () => reportOfUnseenEnd(print.run, print.setup),
	})

const reasonOf = (cause: Cause.Cause<unknown>) => {
	const error = Cause.squash(cause)
	const text =
		error instanceof Error
			? [error.name, error.message].filter((part) => part !== "").join(": ")
			: String(error)

	return text.slice(0, 500)
}

const recordFailedAttempt = (print: RunningPrint, ended: EndedRun, cause: Cause.Cause<unknown>) =>
	Effect.gen(function* () {
		const running = yield* RunningPrintRepository
		const now = yield* DateTime.nowAsDate
		const attempts = print.attempts + 1
		const lastError = reasonOf(cause)
		const failure = (nextAttemptAt: Option.Option<Date>) =>
			running.recordFailure(print.run.firstSeenAt, { attempts, nextAttemptAt, lastError })

		yield* Effect.logError("could not record a print", cause).pipe(
			Effect.annotateLogs({ printerJobId: print.run.printerJobId, attempts }),
		)

		yield* Option.match(waitAfterAttempt(attempts), {
			onSome: (wait) => failure(Option.some(new Date(now.getTime() + Duration.toMillis(wait)))),
			// A print that cannot be settled is stored for review. If even that fails, it waits for the next start of the server.
			onNone: () =>
				store(print, lastReportOf(print, ended, lastError)).pipe(
					Effect.catchCauseIf(
						(storeCause) => !Cause.hasInterrupts(storeCause),
						(storeCause) =>
							Effect.logError("could not store a print for review", storeCause).pipe(
								Effect.annotateLogs({ print: JSON.stringify(print) }),
								Effect.andThen(failure(Option.none())),
							),
					),
				),
		})
	})

const settleEnded = (print: RunningPrint, ended: EndedRun) =>
	reportOf(print, ended).pipe(
		Effect.flatMap((report) => store(print, report)),
		Effect.catchCauseIf(
			(cause) => !Cause.hasInterrupts(cause),
			(cause) => recordFailedAttempt(print, ended, cause),
		),
		Effect.withSpan("settlePrint", {
			attributes: { "print_job.printer_job_id": print.run.printerJobId },
		}),
	)

const startQueued = (print: RunningPrint) =>
	Effect.gen(function* () {
		const running = yield* RunningPrintRepository
		const transactor = yield* Transactor

		if (Option.isNone(print.run.plateName)) return

		yield* transactor.run(
			startQueuedPlate(print.run.plateName.value).pipe(
				Effect.andThen(running.markQueueStarted(print.run.firstSeenAt)),
			),
		)
	})

// A failure is only logged, so it does not stop the other prints, and the next call tries again.
const logged =
	(message: string, print: RunningPrint) =>
	<E, R>(effect: Effect.Effect<void, E, R>) =>
		effect.pipe(
			Effect.catchCauseIf(
				(cause) => !Cause.hasInterrupts(cause),
				(cause) =>
					Effect.logError(message, cause).pipe(
						Effect.annotateLogs({ printerJobId: print.run.printerJobId }),
					),
			),
		)

const isDue = ({ attempts, nextAttemptAt }: RunningPrint, now: Date) =>
	Option.match(nextAttemptAt, {
		onNone: () => attempts === 0,
		onSome: (at) => at <= now,
	})

// Records each ended print that is due, then moves the queue entry of each new running print to printing. Calling it again changes nothing that is already done. Only one call may run at a time.
export const settlePrints = ({ everyOne }: { readonly everyOne: boolean }) =>
	Effect.gen(function* () {
		const running = yield* RunningPrintRepository
		const prints = yield* running.findAll()
		const now = yield* DateTime.nowAsDate

		yield* Effect.forEach(
			prints,
			(print) => {
				if (Option.isNone(print.ended) || !(everyOne || isDue(print, now))) return Effect.void

				return settleEnded(print, print.ended.value).pipe(logged("could not settle a print", print))
			},
			{ discard: true },
		)

		// An ended print is recorded before a newer one takes a queue entry.
		yield* Effect.forEach(
			prints.filter((print) => Option.isNone(print.ended) && !print.queueStarted),
			(print) =>
				startQueued(print).pipe(logged("could not move the queue entry to printing", print)),
			{ discard: true },
		)
	})
