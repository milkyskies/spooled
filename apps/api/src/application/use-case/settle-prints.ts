import { Cause, DateTime, Duration, Effect, Option } from "effect"
import { type EndedRun, PrintEnd, type RunningPrint } from "../../domain/models/running-print"
import { PlateVersionRepository } from "../../domain/repositories/plate-version-repository"
import { RunFileRepository } from "../../domain/repositories/run-file-repository"
import { RunningPrintRepository } from "../../domain/repositories/running-print-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { mergeSlots } from "../../domain/services/merge-slots"
import { waitAfterAttempt } from "../../domain/services/settle-schedule"
import { alertDueUpkeep } from "./alert-due-upkeep"
import { completePrintAlert } from "./alert-print-end"
import { askAboutPrint } from "./ask-about-print"
import { noteFailure } from "./failure-log"
import { reasonOf } from "./reason-of"
import { type ReportedPrint, recordReportedPrint } from "./record-print-job"
import { reportOfFinishedPrint, reportOfUnseenEnd, reportOfUnsettledPrint } from "./report-of-print"
import { savePrintEvent } from "./save-print-event"
import { startLinkedEntry } from "./start-linked-entry"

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
				Effect.tap((recorded) =>
					savePrintEvent({
						kind: "print_ended",
						key: `print_ended:${print.run.firstSeenAt.toISOString()}`,
						printerJobId: Option.some(print.run.printerJobId),
						printJobId: Option.some(recorded.id),
						plateName: print.run.plateName,
						occurredAt: Option.getOrElse(recorded.finishedAt, () => recorded.startedAt),
					}),
				),
				Effect.tap(alertDueUpkeep),
			),
		)

		yield* Effect.logInfo("recorded a print").pipe(
			Effect.annotateLogs({ printJobId: job.id, needsReview: job.needsReview }),
		)
	})

// The file the run saved while it printed, if it saved one, and the plate version whose model it holds.
const runOf = (print: RunningPrint) =>
	Effect.gen(function* () {
		const runFiles = yield* RunFileRepository
		const versions = yield* PlateVersionRepository
		const saved = yield* runFiles.find(print.run.firstSeenAt)
		const versionId = Option.flatMap(saved, ({ plateVersionId }) => plateVersionId)
		const version = yield* Option.match(versionId, {
			onNone: () => Effect.succeedNone,
			onSome: versions.findById,
		})

		return {
			startLink: print.run.startLink,
			slicedFileId: Option.flatMap(saved, ({ slicedFileId }) => slicedFileId),
			version: Option.map(version, ({ id, plateId }) => ({ id, plateId })),
		}
	})

const reportOf = (print: RunningPrint, ended: EndedRun) =>
	Effect.gen(function* () {
		const run = yield* runOf(print)

		return yield* PrintEnd.match(ended.end, {
			Seen: ({ print: finished }) =>
				reportOfFinishedPrint(
					finished,
					print.setup,
					mergeSlots(print.startSlots, ended.slots),
					run,
				),
			NotSeen: () => Effect.succeed(reportOfUnseenEnd(print.run, print.setup, run)),
		})
	})

// What can still be stored of a print once its retries have run out.
const lastReportOf = (print: RunningPrint, ended: EndedRun, reason: string) =>
	Effect.map(runOf(print), (run) =>
		PrintEnd.match(ended.end, {
			Seen: ({ print: finished }) => reportOfUnsettledPrint(finished, print.setup, reason, run),
			NotSeen: () => reportOfUnseenEnd(print.run, print.setup, run),
		}),
	)

const recordFailedAttempt = (print: RunningPrint, ended: EndedRun, cause: Cause.Cause<unknown>) =>
	Effect.gen(function* () {
		const running = yield* RunningPrintRepository
		const now = yield* DateTime.nowAsDate
		const attempts = print.attempts + 1
		const lastError = reasonOf(cause)
		const failure = (nextAttemptAt: Option.Option<Date>) =>
			running.recordFailure(print.run.firstSeenAt, { attempts, nextAttemptAt, lastError })

		yield* noteFailure("printer-listener", "record a print", cause, {
			printerJobId: print.run.printerJobId,
			attempts,
		})

		yield* Option.match(waitAfterAttempt(attempts), {
			onSome: (wait) => failure(Option.some(new Date(now.getTime() + Duration.toMillis(wait)))),
			// A print that cannot be settled is stored for review. If even that fails, it waits for the next start of the server.
			onNone: () =>
				lastReportOf(print, ended, lastError).pipe(
					Effect.flatMap((report) => store(print, report)),
					Effect.catchCauseIf(
						(storeCause) => !Cause.hasInterrupts(storeCause),
						(storeCause) =>
							noteFailure("printer-listener", "store a print for review", storeCause, {
								printerJobId: print.run.printerJobId,
							}).pipe(Effect.andThen(failure(Option.none()))),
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

// The start of a run is saved as an event with the work it leads to, and the run is marked in the same transaction, so the work is queued once. A run spooled started moves its own queue entry in that transaction too.
const saveStart = (print: RunningPrint) =>
	Effect.gen(function* () {
		const running = yield* RunningPrintRepository
		const transactor = yield* Transactor

		yield* transactor.run(
			savePrintEvent({
				kind: "print_started",
				key: `print_started:${print.run.firstSeenAt.toISOString()}`,
				printerJobId: Option.some(print.run.printerJobId),
				printJobId: Option.none(),
				plateName: print.run.plateName,
				occurredAt: print.run.firstSeenAt,
			}).pipe(
				Effect.andThen(
					Option.match(print.run.startLink, {
						onNone: () => Effect.void,
						onSome: ({ queueEntryId }) => startLinkedEntry(queueEntryId),
					}),
				),
				Effect.andThen(running.markQueueStarted(print.run.firstSeenAt)),
			),
		)
	})

// A failure is only logged, so it does not stop the other prints, and the next call tries again.
const logged =
	(doing: string, print: RunningPrint) =>
	<E, R>(effect: Effect.Effect<void, E, R>) =>
		effect.pipe(
			Effect.catchCauseIf(
				(cause) => !Cause.hasInterrupts(cause),
				(cause) =>
					noteFailure("printer-listener", doing, cause, {
						printerJobId: print.run.printerJobId,
					}),
			),
		)

const isDue = ({ attempts, nextAttemptAt }: RunningPrint, now: Date) =>
	Option.match(nextAttemptAt, {
		onNone: () => attempts === 0,
		onSome: (at) => at <= now,
	})

// Records each ended print that is due, then saves the start of each new running print as an event, whose action moves its queue entry to printing. Calling it again changes nothing that is already done. Only one call may run at a time.
export const settlePrints = ({ everyOne }: { readonly everyOne: boolean }) =>
	Effect.gen(function* () {
		const running = yield* RunningPrintRepository
		const prints = yield* running.findAll()
		const now = yield* DateTime.nowAsDate

		yield* Effect.forEach(
			prints,
			(print) => {
				if (Option.isNone(print.ended) || !(everyOne || isDue(print, now))) return Effect.void

				return settleEnded(print, print.ended.value).pipe(logged("settle a print", print))
			},
			{ discard: true },
		)

		// An ended print is recorded before a newer one takes a queue entry.
		yield* Effect.forEach(
			prints.filter((print) => Option.isNone(print.ended) && !print.queueStarted),
			(print) => saveStart(print).pipe(logged("save the start of a print", print)),
			{ discard: true },
		)
	})
