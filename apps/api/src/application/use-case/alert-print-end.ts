import { DateTime, Duration, Effect, Match, Option } from "effect"
import { AlertSubject } from "../../domain/models/alert"
import type { PrintJobDetail } from "../../domain/models/print-job"
import { PrintEnd, type RunRecord } from "../../domain/models/running-print"
import { AlertRepository } from "../../domain/repositories/alert-repository"
import { AlertChannel } from "../../domain/services/alert-channel"
import { alertKeys } from "../../domain/services/alert-keys"
import { printedPlateName } from "../../domain/services/printed-plate-name"
import { raiseAlert } from "./raise-alert"

// The alert waits this long for the print to be recorded, so that it can say what the print used.
const recordingWait = Duration.seconds(30)

// An end found late is no news when the run was last heard of longer ago than this.
const oldNews = Duration.hours(6)

// heardAt is the moment the printer last reported the run before the report that ended it.
export const alertPrintEnd = ({
	run,
	end,
	heardAt,
}: {
	readonly run: RunRecord
	readonly end: PrintEnd
	readonly heardAt: Option.Option<Date>
}) =>
	PrintEnd.match(end, {
		// How an unseen end went is unknown, so there is nothing to say.
		NotSeen: () => Effect.void,
		Seen: ({ print }) =>
			Effect.gen(function* () {
				const now = yield* DateTime.nowAsDate
				const reportedLate = Option.isNone(print.finishedAt) || Option.isSome(print.endGapSeconds)
				const long = Option.exists(
					heardAt,
					(at) => now.getTime() - at.getTime() > Duration.toMillis(oldNews),
				)

				if (reportedLate && long) return

				const minutes = Option.map(print.finishedAt, (finishedAt) =>
					Math.max(0, Math.round((finishedAt.getTime() - print.startedAt.getTime()) / 60_000)),
				).pipe(Option.filter(() => print.startKnown))

				yield* raiseAlert({
					event: Match.value(print.outcome).pipe(
						Match.when("success", () => "printFinished" as const),
						Match.whenOr("failed", "cancelled", () => "printFailed" as const),
						Match.exhaustive,
					),
					key: alertKeys.printEnd(run.printerJobId),
					delay: recordingWait,
					subject: AlertSubject.cases.PrintEnded.make({
						plate: Option.orElse(run.plateName, () => printedPlateName(print.file.subtaskName)),
						outcome: print.outcome,
						minutes,
						progressPercent: print.progress,
						reportedLate,
						recorded: Option.none(),
					}),
				})
			}),
	})

// Adds what the recorded job knows to the alert of its print, and lets the alert go at once.
export const completePrintAlert = (
	printerJobId: RunRecord["printerJobId"],
	job: Pick<PrintJobDetail, "id" | "gramsEstimate" | "filaments">,
	answerToken: Option.Option<string>,
) =>
	Effect.gen(function* () {
		const channel = yield* AlertChannel
		const alerts = yield* AlertRepository
		const now = yield* DateTime.nowAsDate

		if (Option.isNone(channel.publicKey)) return

		const open = yield* alerts.findOpen(alertKeys.printEnd(printerJobId))

		if (Option.isNone(open)) return

		const { id, subject } = open.value

		if (!AlertSubject.guards.PrintEnded(subject)) return

		const recorded = Option.some({
			printJobId: job.id,
			grams: Option.liftPredicate(job.filaments, (used) => used.length > 0).pipe(
				Option.map((used) => used.reduce((total, filament) => total + filament.grams, 0)),
			),
			gramsEstimated: Option.isSome(job.gramsEstimate),
			answerToken,
		})

		yield* alerts.saveSubject(id, { ...subject, recorded }, now)
	})
