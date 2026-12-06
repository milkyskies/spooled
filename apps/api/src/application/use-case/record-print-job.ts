import { Effect, Option, Schema } from "effect"
import type { BedNotFound } from "../../domain/models/bed-not-found"
import type { DesignNotFound } from "../../domain/models/design-not-found"
import type { NozzleDoesNotFit } from "../../domain/models/nozzle-does-not-fit"
import type { NozzleNotFound } from "../../domain/models/nozzle-not-found"
import { OutputsRequireSuccessfulJob } from "../../domain/models/outputs-require-successful-job"
import type { PlateId } from "../../domain/models/plate-id"
import type { PlateVersionId } from "../../domain/models/plate-version"
import {
	type GramsEstimate,
	PrinterJobId,
	type PrintJobDetail,
	PrintMinutes,
	PrintOutcome,
	PrintPurpose,
	PrintSource,
	Quantity,
} from "../../domain/models/print-job"
import { PrintJobId } from "../../domain/models/print-job-id"
import type { PrintSetup } from "../../domain/models/print-setup"
import type { ProductNotFound } from "../../domain/models/product-not-found"
import type { QueueEntryId } from "../../domain/models/queue-entry"
import type { SlicedFileId } from "../../domain/models/sliced-file"
import { SpoolId } from "../../domain/models/spool"
import { SpoolNotFound } from "../../domain/models/spool-not-found"
import { StockMovementId } from "../../domain/models/stock"
import {
	BedKey,
	Moment,
	Name,
	NozzleKey,
	PositiveGrams,
	Sku,
	Slug,
} from "../../domain/models/values"
import type { BedRepository } from "../../domain/repositories/bed-repository"
import { DbError } from "../../domain/repositories/db-error"
import type { DesignRepository } from "../../domain/repositories/design-repository"
import type { NozzleRepository } from "../../domain/repositories/nozzle-repository"
import type { OrderRepository } from "../../domain/repositories/order-repository"
import type { PlateRepository } from "../../domain/repositories/plate-repository"
import type { PlateVersionRepository } from "../../domain/repositories/plate-version-repository"
import { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import type { ProductRepository } from "../../domain/repositories/product-repository"
import { QueueRepository } from "../../domain/repositories/queue-repository"
import type { SettingRepository } from "../../domain/repositories/setting-repository"
import type { SlicedFileRepository } from "../../domain/repositories/sliced-file-repository"
import { SpoolRepository } from "../../domain/repositories/spool-repository"
import { StockRepository } from "../../domain/repositories/stock-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { CurrentActor } from "../../domain/services/current-actor"
import { IdGenerator } from "../../domain/services/id-generator"
import { withCosts } from "../../domain/services/job-cost"
import { PlateMatch } from "../../domain/services/match-plate"
import { stockedOutputs } from "../../domain/services/print-job-stock"
import { recordedCharge } from "../../domain/services/spool-charge"
import { advanceQueue } from "./advance-queue"
import { getDesignBySlug } from "./get-design-by-slug"
import { getProductBySku } from "./get-product-by-sku"
import { getSettings } from "./get-settings"
import { joinPlateVersion } from "./join-plate-version"
import { matchPrintedPlate } from "./match-printed-plate"
import { matchRunEntry } from "./match-run-entry"
import { readPlateOutputs } from "./read-plate-outputs"
import { resolvePrintBed, resolvePrintNozzle } from "./resolve-print-setup"

const FilamentUsage = Schema.Struct({
	spoolId: SpoolId.annotate({ description: "The id of the physical spool, from the spool list." }),
	grams: PositiveGrams.annotate({
		description: "Filament this job used from the spool, in grams, such as 12.34.",
	}),
})

const OutputItem = Schema.Struct({
	productSku: Sku.annotate({ description: "The SKU of the finished product, from the catalogue." }),
	quantity: Quantity.annotate({ description: "How many finished items of this product." }),
})

const listsEachOnce = <A>(identify: (item: A) => string, expected: string) =>
	Schema.makeFilter(
		(items: ReadonlyArray<A>) => new Set(items.map(identify)).size === items.length,
		{ expected },
	)

export const RecordPrintJobInput = Schema.Struct({
	startedAt: Moment,
	finishedAt: Schema.OptionFromOptionalNullOr(Moment),
	minutes: Schema.OptionFromOptionalNullOr(
		PrintMinutes.annotate({ description: "How long the printer ran, in minutes." }),
	),
	plate: Schema.OptionFromOptionalNullOr(
		Name.annotate({
			description:
				"The plate name from the design's plates.toml. A recorded plate of this name takes its queue entry and gives a successful job its outputs.",
		}),
	),
	designSlug: Schema.OptionFromOptionalNullOr(
		Slug.annotate({ description: "The slug of the design that was printed." }),
	),
	outcome: PrintOutcome,
	purpose: PrintPurpose,
	failureReason: Schema.OptionFromOptionalNullOr(Schema.String),
	notes: Schema.OptionFromOptionalNullOr(Schema.String),
	source: Schema.OptionFromOptionalNullOr(
		PrintSource.annotate({
			description: "Defaults to manual. Use printer for a job the printer reported.",
		}),
	),
	printerJobId: Schema.OptionFromOptionalNullOr(
		PrinterJobId.annotate({
			description:
				"The printer's own job id. Sending a stored id again returns the stored job and changes nothing.",
		}),
	),
	needsReview: Schema.OptionFromOptionalNullOr(
		Schema.Boolean.annotate({
			description:
				"True when something about the job is unknown, such as which spool it used. Defaults to false.",
		}),
	),
	reviewNote: Schema.OptionFromOptionalNullOr(
		Schema.String.annotate({ description: "What is missing or estimated about the job." }),
	),
	leftNozzleKey: Schema.OptionFromOptionalNullOr(
		NozzleKey.annotate({
			description:
				"The key of the nozzle that was on the left, the direct drive, when the print started. Omit when it is unknown.",
		}),
	),
	rightNozzleKey: Schema.OptionFromOptionalNullOr(
		NozzleKey.annotate({
			description:
				"The key of the nozzle that was on the right, the bowden, when the print started. Omit when it is unknown.",
		}),
	),
	bedKey: Schema.OptionFromOptionalNullOr(
		BedKey.annotate({
			description:
				"The key of the build plate that was on the printer when the print started. Omit when it is unknown.",
		}),
	),
	filaments: Schema.Array(FilamentUsage)
		.annotate({
			description:
				"Grams used per spool, each spool once. Pass an empty list when no filament was used.",
		})
		.check(listsEachOnce((usage) => usage.spoolId, "each spool listed once")),
	outputs: Schema.OptionFromOptionalNullOr(
		Schema.Array(OutputItem)
			.annotate({
				description:
					"Finished items per product, each SKU once. Only for a successful job. Omit it for a successful job of a recorded plate, and the plate supplies the items. They go into stock only when the purpose is stock.",
			})
			.check(listsEachOnce((output) => output.productSku, "each product SKU listed once")),
	),
})
export type RecordPrintJobInput = typeof RecordPrintJobInput.Type

type SetupKey = "leftNozzleKey" | "rightNozzleKey" | "bedKey"

// What the printer reports about a print. It names no purpose, and its setup is what spooled had stored as fitted.
export type ReportedPrint = Omit<RecordPrintJobInput, "purpose" | SetupKey> & {
	readonly setup: PrintSetup
	// Only the listener estimates grams, so a job entered by hand is never marked.
	readonly gramsEstimate: Option.Option<GramsEstimate>
	// False for a print whose end nobody saw, so its queue entry is left to the owner.
	readonly advancesQueue: boolean
	// The queue entry and plate of the start spooled made for the run, which win over the plate name.
	readonly queueEntryId: Option.Option<QueueEntryId>
	readonly plateId: Option.Option<PlateId>
	// The file the run saved while it printed, which the job links to in place of its plate's file.
	readonly slicedFileId: Option.Option<SlicedFileId>
	// The plate version whose model the saved file holds, which the job joins.
	readonly versionId: Option.Option<PlateVersionId>
	// True when no start in spooled sent the run.
	readonly startedOutside: boolean
}

type PrintJobToStore = ReportedPrint & {
	readonly purpose: Option.Option<PrintPurpose>
}

const findReported = (printerJobId: Option.Option<PrinterJobId>) =>
	Effect.gen(function* () {
		const printJobs = yield* PrintJobRepository

		if (Option.isNone(printerJobId)) return Option.none()

		return yield* printJobs.findByPrinterJobId(printerJobId.value)
	})

const lockSpool = (id: SpoolId) =>
	Effect.gen(function* () {
		const spools = yield* SpoolRepository
		const found = yield* spools.findForUpdate(id)

		if (Option.isNone(found)) {
			return yield* new SpoolNotFound({ id })
		}

		return found.value
	})

// The entry of a run spooled started, while it still waits for the run.
const linkedEntry = (id: QueueEntryId) =>
	Effect.gen(function* () {
		const queue = yield* QueueRepository

		yield* queue.lock()

		return Option.filter(
			yield* queue.findById(id),
			({ status }) => status === "queued" || status === "printing",
		)
	})

export const OUTSIDE_NOTE = "Printed outside spooled: link it to a plate, or keep it as a one-off."

type Review = {
	readonly needsReview: boolean
	readonly reviewNote: Option.Option<string>
}

const flagged = (review: Review, note: string): Review => ({
	needsReview: true,
	reviewNote: Option.some([...Option.toArray(review.reviewNote), note].join(" ")),
})

const ambiguousNote = (input: PrintJobToStore, match: PlateMatch) =>
	Option.liftPredicate(match, PlateMatch.$is("Ambiguous")).pipe(
		Option.filter(() => input.outcome === "success"),
		Option.map(
			({ name, designSlugs }) =>
				`The plate name "${name}" is on the designs ${designSlugs.join(" and ")}, so no plate or queue entry was matched.`,
		),
	)

// A run spooled did not start, under a name no plate has, was printed outside spooled. Only a start spooled made gives a run its queue entry.
const isOutside = (input: PrintJobToStore, match: PlateMatch) =>
	Option.contains(input.source, "printer") &&
	Option.isNone(input.queueEntryId) &&
	PlateMatch.$is("Unmatched")(match)

const reviewOf = (input: PrintJobToStore, match: PlateMatch): Review => {
	const asGiven: Review = {
		needsReview: Option.getOrElse(input.needsReview, () => false),
		reviewNote: input.reviewNote,
	}
	const reviewed = Option.match(ambiguousNote(input, match), {
		onNone: () => asGiven,
		onSome: (note) => flagged(asGiven, note),
	})

	return isOutside(input, match) ? flagged(reviewed, OUTSIDE_NOTE) : reviewed
}

// Runs inside one transaction, so the job, its spool deductions, its stock and its queue entry commit together or not at all.
const storePrintJob = (input: PrintJobToStore) =>
	Effect.gen(function* () {
		const printJobs = yield* PrintJobRepository
		const spools = yield* SpoolRepository
		const stock = yield* StockRepository
		const ids = yield* IdGenerator
		const alreadyStored = yield* findReported(input.printerJobId)

		if (Option.isSome(alreadyStored)) return alreadyStored.value

		const designId = yield* Option.match(input.designSlug, {
			onNone: () => Effect.succeedNone,
			onSome: (slug) => getDesignBySlug({ slug }).pipe(Effect.map((d) => Option.some(d.id))),
		})
		const listed = yield* Effect.forEach(
			Option.getOrElse(input.outputs, () => []),
			(output) =>
				getProductBySku(output.productSku).pipe(
					Effect.map((product) => ({ productId: product.id, quantity: output.quantity })),
				),
		)
		const match = yield* matchPrintedPlate(input.plate, designId, input.plateId)
		const matchedPlate = Option.liftPredicate(match, PlateMatch.$is("Matched")).pipe(
			Option.map(({ plate }) => plate),
		)
		const entry = yield* Option.match(input.queueEntryId, {
			onNone: () => matchRunEntry(match),
			onSome: linkedEntry,
		})
		// A job that names no purpose takes it from the queue entry of its run, even one that failed, so an own print never counts as a product's failure.
		const purpose = Option.getOrElse(input.purpose, () =>
			Option.match(entry, { onNone: () => "stock" as const, onSome: (found) => found.purpose }),
		)
		// A successful run that lists nothing prints what its plate lists.
		const printedPlate = Option.filter(
			matchedPlate,
			() => input.outcome === "success" && listed.length === 0,
		)
		const outputs = yield* Option.match(printedPlate, {
			onNone: () => Effect.succeed(listed),
			onSome: (plate) => readPlateOutputs(plate, { forStock: purpose === "stock" }),
		})
		// Every job locks its spools in the same order, so two jobs cannot deadlock on each other.
		const usages = yield* Effect.forEach(
			input.filaments.toSorted((a, b) => a.spoolId.localeCompare(b.spoolId)),
			(usage) =>
				lockSpool(usage.spoolId).pipe(Effect.map((spool) => ({ spool, grams: usage.grams }))),
		)
		const id = PrintJobId.make(yield* ids.nextId())

		const inserted = yield* printJobs.insert(
			{
				id,
				startedAt: input.startedAt,
				finishedAt: input.finishedAt,
				minutes: input.minutes,
				plate: input.plate,
				designId: Option.orElse(designId, () =>
					Option.map(matchedPlate, (plate) => plate.designId),
				),
				outcome: input.outcome,
				purpose,
				failureReason: input.failureReason,
				notes: input.notes,
				source: Option.getOrElse(input.source, () => "manual" as const),
				printerJobId: input.printerJobId,
				...reviewOf(input, match),
				gramsEstimate: input.gramsEstimate,
				plateId: Option.map(printedPlate, (plate) => plate.id),
				slicedFileId: input.slicedFileId,
				startedOutside: input.startedOutside,
				...input.setup,
			},
			usages.map(({ spool, grams }) => ({ grams, ...recordedCharge(spool, grams) })),
			outputs,
		)

		// A refused insert means the same report was stored a moment ago, so its spools and stock are already counted.
		if (inserted) {
			const actor = yield* CurrentActor
			const at = Option.getOrElse(input.finishedAt, () => input.startedAt)

			yield* Effect.forEach(
				usages,
				({ spool, grams }) => {
					const used = spool.consume(grams)

					return Effect.all(
						[
							spools.update(spool.id, { status: used.status }),
							spools.changeGrams(spool.id, {
								kind: "printed",
								toGrams: used.remainingGrams,
								at,
								actor: actor.name,
								reason: Option.none(),
								printJobId: Option.some(id),
							}),
						],
						{ discard: true },
					)
				},
				{ discard: true },
			)

			// Only a successful job has outputs, so every output of a stock job is an item that came into stock.
			const printed = yield* Effect.forEach(stockedOutputs({ purpose, outputs }), (output) =>
				ids.nextId().pipe(
					Effect.map((movementId) => ({
						id: StockMovementId.make(movementId),
						productId: output.productId,
						quantity: output.quantity,
						reason: "printed" as const,
						printJobId: Option.some(id),
						orderId: Option.none(),
						at: Option.getOrElse(input.finishedAt, () => input.startedAt),
						notes: Option.none(),
					})),
				),
			)

			yield* stock.insert(printed)

			yield* Option.match(matchedPlate, {
				onNone: () => Effect.void,
				onSome: (plate) =>
					joinPlateVersion({
						plateId: plate.id,
						printJobId: id,
						startedAt: input.startedAt,
						savedFile: input.slicedFileId,
						pinned: Option.orElse(
							Option.flatMap(entry, (found) => found.pinnedVersionId),
							() => input.versionId,
						),
					}),
			})

			if (input.advancesQueue && Option.isSome(entry)) {
				yield* advanceQueue({ entry: entry.value, outcome: input.outcome, printJobId: id })
			}
		}

		const stored = inserted
			? yield* printJobs.findById(id)
			: yield* findReported(input.printerJobId)

		if (Option.isNone(stored)) {
			return yield* new DbError({ cause: "the stored print job could not be read back" })
		}

		return stored.value
	})

type RecordError =
	| DbError
	| DesignNotFound
	| ProductNotFound
	| SpoolNotFound
	| OutputsRequireSuccessfulJob

type RecordServices =
	| PrintJobRepository
	| DesignRepository
	| ProductRepository
	| SpoolRepository
	| SettingRepository
	| StockRepository
	| PlateRepository
	| PlateVersionRepository
	| SlicedFileRepository
	| QueueRepository
	| OrderRepository
	| Transactor
	| IdGenerator

const record = (
	input: PrintJobToStore,
): Effect.Effect<PrintJobDetail, RecordError, RecordServices> =>
	Effect.gen(function* () {
		const transactor = yield* Transactor
		const hasOutputs = Option.exists(input.outputs, (outputs) => outputs.length > 0)

		if (hasOutputs && input.outcome !== "success") {
			return yield* new OutputsRequireSuccessfulJob({ outcome: input.outcome })
		}

		const stored = yield* transactor.run(storePrintJob(input))
		const settings = yield* getSettings({})

		return withCosts(stored, settings)
	}).pipe(Effect.withSpan("recordPrintJob", { attributes: { "print_job.outcome": input.outcome } }))

export const recordPrintJob = (
	input: RecordPrintJobInput,
): Effect.Effect<
	PrintJobDetail,
	RecordError | NozzleNotFound | NozzleDoesNotFit | BedNotFound,
	RecordServices | NozzleRepository | BedRepository
> =>
	Effect.gen(function* () {
		const setup: PrintSetup = {
			leftNozzleId: yield* resolvePrintNozzle("left-nozzle", input.leftNozzleKey),
			rightNozzleId: yield* resolvePrintNozzle("right-nozzle", input.rightNozzleKey),
			bedId: yield* resolvePrintBed(input.bedKey),
		}

		return yield* record({
			...input,
			setup,
			gramsEstimate: Option.none(),
			advancesQueue: true,
			queueEntryId: Option.none(),
			plateId: Option.none(),
			slicedFileId: Option.none(),
			versionId: Option.none(),
			startedOutside: false,
			purpose: Option.some(input.purpose),
		})
	})

// The printer cannot say why it printed, so the job takes the purpose of the queue entry of its run, and is stock without one.
export const recordReportedPrint = (print: ReportedPrint) =>
	record({ ...print, purpose: Option.none() })
