import { Effect, Option, Result } from "effect"
import type { FinishedPrint } from "../../domain/models/finished-print"
import type { PrintSetup } from "../../domain/models/print-setup"
import type { RunRecord } from "../../domain/models/running-print"
import type { SlotLoad } from "../../domain/models/slot-load"
import { attributePrint } from "../../domain/services/attribute-print"
import { failureReasonOf } from "../../domain/services/failure-reason"
import { startedAtOf } from "../../domain/services/print-tracker"
import { printedPlateName } from "../../domain/services/printed-plate-name"
import { PrinterErrorTexts } from "../../domain/services/printer-error-texts"
import { PrinterFiles } from "../../domain/services/printer-files"
import type { ReportedPrint } from "./record-print-job"

const minutesBetween = (from: Date, to: Date) =>
	Math.max(0, Math.round((to.getTime() - from.getTime()) / 60_000))

const printerReport = {
	designSlug: Option.none(),
	source: Option.some("printer" as const),
	outputs: Option.none(),
}

const lateEndNote = (gap: number) =>
	`spooled restarted or lost the printer as this print ended, and heard the end ${gap} seconds after the last report before. The print ended within those ${gap} seconds before its end time.`

// The job of a finished print before any filament is charged to it.
const withoutGrams = (
	print: FinishedPrint,
	setup: PrintSetup,
	failureReason: Option.Option<string>,
) => ({
	...printerReport,
	notes: Option.map(print.endGapSeconds, lateEndNote),
	failureReason,
	startedAt: print.startedAt,
	finishedAt: print.finishedAt,
	minutes: print.startKnown
		? Option.map(print.finishedAt, (end) => minutesBetween(print.startedAt, end))
		: Option.none(),
	plate: printedPlateName(print.file.subtaskName),
	outcome: print.outcome,
	printerJobId: Option.some(print.printerJobId),
	advancesQueue: true,
	setup,
})

// Only a print that stopped partway needs the layers, and only one that reported a layer can be told apart by them.
const readLayers = (print: FinishedPrint) =>
	Effect.gen(function* () {
		const files = yield* PrinterFiles

		if (print.outcome === "success" || Option.isNone(print.lastLayer)) {
			return Result.fail("the print reported no layer")
		}

		return yield* files
			.slicedLayers(print.file, print.startedAt)
			.pipe(Effect.result, Effect.map(Result.mapError(({ reason }) => reason)))
	})

// Reads the print's sliced file, which can take a while, and works out what to charge to which spool.
export const reportOfFinishedPrint = (
	print: FinishedPrint,
	setup: PrintSetup,
	slots: ReadonlyArray<SlotLoad>,
) =>
	Effect.gen(function* () {
		const files = yield* PrinterFiles
		const texts = yield* PrinterErrorTexts
		const read = yield* files.slicedFilaments(print.file, print.startedAt).pipe(Effect.result)
		const sliced = Result.map(read, ({ filaments }) => filaments)
		const keptFile = Result.match(read, {
			onFailure: () => Option.none<string>(),
			onSuccess: (found) => found.keptFile,
		})
		const attribution = attributePrint(print, sliced, slots, yield* readLayers(print), keptFile)
		const faults = yield* Effect.forEach(
			Option.getOrElse(print.faults, () => []),
			(fault) => texts.find(fault.key).pipe(Effect.map((text) => ({ code: fault.code, text }))),
		)
		const report: ReportedPrint = {
			...withoutGrams(print, setup, failureReasonOf(print.outcome, faults)),
			needsReview: Option.some(attribution.needsReview),
			reviewNote: attribution.reviewNote,
			gramsEstimate: attribution.gramsEstimate,
			filaments: attribution.filaments,
		}

		return report
	})

const unchargedForReview = (note: string) => ({
	needsReview: Option.some(true),
	reviewNote: Option.some(note),
	gramsEstimate: Option.none(),
	filaments: [],
})

export const reportOfUnsettledPrint = (
	print: FinishedPrint,
	setup: PrintSetup,
	reason: string,
): ReportedPrint => ({
	...withoutGrams(
		print,
		setup,
		failureReasonOf(
			print.outcome,
			Option.getOrElse(print.faults, () => []).map(({ code }) => ({ code, text: Option.none() })),
		),
	),
	...unchargedForReview(
		`spooled could not settle this print, so no grams were recorded. The last attempt failed with: ${reason}`,
	),
})

// A job cannot be stored without a result, so an end nobody saw is stored as failed and flagged.
export const reportOfUnseenEnd = (run: RunRecord, setup: PrintSetup): ReportedPrint => ({
	...printerReport,
	notes: Option.none(),
	failureReason: Option.none(),
	...unchargedForReview(
		"spooled did not see this print end. The printer went idle or showed another print. It is stored as failed, with no minutes, no grams and its queue entry unchanged.",
	),
	startedAt: startedAtOf(run),
	finishedAt: Option.none(),
	minutes: Option.none(),
	plate: run.plateName,
	outcome: "failed",
	printerJobId: Option.some(run.printerJobId),
	advancesQueue: false,
	setup,
})
