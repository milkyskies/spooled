import { Effect, Option } from "effect"
import type { FinishedPrint } from "../../domain/models/finished-print"
import { PrinterSlotRepository } from "../../domain/repositories/printer-slot-repository"
import { attributePrint } from "../../domain/services/attribute-print"
import { PrinterFiles } from "../../domain/services/printer-files"
import { recordPrintJob } from "./record-print-job"

const minutesBetween = (from: Date, to: Date) =>
	Math.max(0, Math.round((to.getTime() - from.getTime()) / 60_000))

// The plate column holds a trimmed name of at most 200 characters.
const plateName = (subtaskName: Option.Option<string>) =>
	Option.map(subtaskName, (name) => name.trim().slice(0, 200).trim()).pipe(
		Option.filter((name) => name.length > 0),
	)

export const recordFinishedPrint = (print: FinishedPrint) =>
	Effect.gen(function* () {
		const files = yield* PrinterFiles
		const slots = yield* PrinterSlotRepository
		const sliced = yield* files.slicedFilaments(print.file).pipe(
			Effect.mapError((error) => error.reason),
			Effect.result,
		)
		const attribution = attributePrint(print, sliced, yield* slots.findAll())

		return yield* recordPrintJob({
			startedAt: print.startedAt,
			finishedAt: print.finishedAt,
			minutes: print.startKnown
				? Option.map(print.finishedAt, (end) => minutesBetween(print.startedAt, end))
				: Option.none(),
			plate: plateName(print.file.subtaskName),
			designSlug: Option.none(),
			outcome: print.outcome,
			purpose: "stock",
			failureReason: Option.none(),
			notes: Option.none(),
			source: Option.some("printer" as const),
			printerJobId: Option.some(print.printerJobId),
			needsReview: Option.some(attribution.needsReview),
			reviewNote: attribution.reviewNote,
			filaments: attribution.filaments,
			outputs: Option.none(),
		})
	}).pipe(
		Effect.withSpan("recordFinishedPrint", {
			attributes: { "print_job.printer_job_id": print.printerJobId },
		}),
	)
