import { Effect, Option, Result } from "effect"
import type { FinishedPrint } from "../../domain/models/finished-print"
import type { PlateId } from "../../domain/models/plate-id"
import type { PlateVersionId } from "../../domain/models/plate-version"
import type { PrintSetup } from "../../domain/models/print-setup"
import type { RunRecord } from "../../domain/models/running-print"
import type { SlicedFileId } from "../../domain/models/sliced-file"
import type { SlotLoad } from "../../domain/models/slot-load"
import { attributePrint } from "../../domain/services/attribute-print"
import { failureReasonOf } from "../../domain/services/failure-reason"
import { startedAtOf } from "../../domain/services/print-tracker"
import { printedPlateName } from "../../domain/services/printed-plate-name"
import { PrinterErrorTexts } from "../../domain/services/printer-error-texts"
import { PrinterFiles } from "../../domain/services/printer-files"
import type { RunLink } from "../../domain/services/run-link"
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

// What is known of the run a print came from.
export type PrintRun = {
	readonly startLink: Option.Option<RunLink>
	// The file the run saved while it printed.
	readonly slicedFileId: Option.Option<SlicedFileId>
	// The plate version whose model the saved file holds.
	readonly version: Option.Option<{ readonly id: PlateVersionId; readonly plateId: PlateId }>
}

// A run spooled started takes its start's plate and queue entry, whatever the printer called the file. A run that saved a file of a known version takes that version's plate. A run that saved its file links to it.
const linkedTo = ({ startLink, slicedFileId, version }: PrintRun) => ({
	queueEntryId: Option.map(startLink, ({ queueEntryId }) => queueEntryId),
	plateId: Option.orElse(
		Option.flatMap(startLink, ({ plateId }) => plateId),
		() => Option.map(version, ({ plateId }) => plateId),
	),
	slicedFileId,
	versionId: Option.map(version, ({ id }) => id),
	startedOutside: Option.isNone(startLink),
})

const plateOf = (print: FinishedPrint, startLink: Option.Option<RunLink>) =>
	Option.match(startLink, {
		onNone: () => printedPlateName(print.file.subtaskName),
		onSome: ({ plateName }) => Option.some(plateName),
	})

// The job of a finished print before any filament is charged to it.
const withoutGrams = (
	print: FinishedPrint,
	setup: PrintSetup,
	failureReason: Option.Option<string>,
	run: PrintRun,
) => ({
	...linkedTo(run),
	...printerReport,
	notes: Option.map(print.endGapSeconds, lateEndNote),
	failureReason,
	startedAt: print.startedAt,
	finishedAt: print.finishedAt,
	minutes: print.startKnown
		? Option.map(print.finishedAt, (end) => minutesBetween(print.startedAt, end))
		: Option.none(),
	plate: plateOf(print, run.startLink),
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
	run: PrintRun,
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
		// The plate read at the start is checked against the run's plate name, which for a linked run is the start's.
		const named = Option.match(plateOf(print, run.startLink), {
			onNone: () => print,
			onSome: (plate) => ({ ...print, file: { ...print.file, subtaskName: Option.some(plate) } }),
		})
		const attribution = attributePrint(named, sliced, slots, yield* readLayers(print), keptFile)
		const faults = yield* Effect.forEach(
			Option.getOrElse(print.faults, () => []),
			(fault) => texts.find(fault.key).pipe(Effect.map((text) => ({ code: fault.code, text }))),
		)
		const report: ReportedPrint = {
			...withoutGrams(print, setup, failureReasonOf(print.outcome, faults), run),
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
	run: PrintRun,
): ReportedPrint => ({
	...withoutGrams(
		print,
		setup,
		failureReasonOf(
			print.outcome,
			Option.getOrElse(print.faults, () => []).map(({ code }) => ({ code, text: Option.none() })),
		),
		run,
	),
	...unchargedForReview(
		`spooled could not settle this print, so no grams were recorded. The last attempt failed with: ${reason}`,
	),
})

// A job cannot be stored without a result, so an end nobody saw is stored as failed and flagged.
export const reportOfUnseenEnd = (
	run: RunRecord,
	setup: PrintSetup,
	printRun: PrintRun,
): ReportedPrint => ({
	...printerReport,
	...linkedTo(printRun),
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
