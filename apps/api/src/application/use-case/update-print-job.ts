import { DateTime, Effect, Option, Schema } from "effect"
import type { BedNotFound } from "../../domain/models/bed-not-found"
import type { NozzleDoesNotFit } from "../../domain/models/nozzle-does-not-fit"
import type { NozzleNotFound } from "../../domain/models/nozzle-not-found"
import { PrintEndsBeforeStart } from "../../domain/models/print-ends-before-start"
import {
	type PrintJobRecord,
	PrintMinutes,
	PrintOutcome,
	PrintPurpose,
} from "../../domain/models/print-job"
import { PrintJobChanged } from "../../domain/models/print-job-changed"
import {
	CorrectedPrintJob,
	PrintJobEdit,
	PrintJobEditId,
	type PrintJobNotice,
	type PrintStockChange,
	type SpoolWeightChange,
} from "../../domain/models/print-job-edit"
import { PrintJobId } from "../../domain/models/print-job-id"
import { PrintJobNotFound } from "../../domain/models/print-job-not-found"
import { SpoolId } from "../../domain/models/spool"
import { SpoolNotFound } from "../../domain/models/spool-not-found"
import { StockMovementId } from "../../domain/models/stock"
import { StockAlreadyGone } from "../../domain/models/stock-already-gone"
import { BedKey, Moment, NozzleKey, PositiveGrams } from "../../domain/models/values"
import type { BedRepository } from "../../domain/repositories/bed-repository"
import { DbError } from "../../domain/repositories/db-error"
import type { NozzleRepository } from "../../domain/repositories/nozzle-repository"
import type { PlateRepository } from "../../domain/repositories/plate-repository"
import { PrintJobEditRepository } from "../../domain/repositories/print-job-edit-repository"
import { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import { QueueRepository } from "../../domain/repositories/queue-repository"
import type { SettingRepository } from "../../domain/repositories/setting-repository"
import { SpoolRepository } from "../../domain/repositories/spool-repository"
import { StockRepository } from "../../domain/repositories/stock-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { CurrentActor } from "../../domain/services/current-actor"
import { IdGenerator } from "../../domain/services/id-generator"
import { withCosts } from "../../domain/services/job-cost"
import { PlateMatch } from "../../domain/services/match-plate"
import {
	type CorrectablePrint,
	fieldChanges,
	gramsMoved,
	itemsSetAside,
	shiftSpool,
	stockShortages,
	storedGrams,
} from "../../domain/services/print-correction"
import { stockCorrections } from "../../domain/services/print-job-stock"
import { getSettings } from "./get-settings"
import { matchPrintedPlate } from "./match-printed-plate"
import { readPlateOutputs } from "./read-plate-outputs"
import { resolvePrintBed, resolvePrintNozzle } from "./resolve-print-setup"

const CorrectedUsage = Schema.Struct({
	spoolId: SpoolId.annotate({ description: "The id of the physical spool, from the spool list." }),
	grams: PositiveGrams.annotate({
		description: "Filament this job used from the spool, in grams, such as 12.34.",
	}),
})

// What an assistant may change. Grams, spools, times and the result are left to the owner.
export const AssistantPrintJobChanges = Schema.Struct({
	// The updatedAt of the print as the caller read it. A print that changed since is left alone.
	seenUpdatedAt: Moment,
	purpose: Schema.optionalKey(PrintPurpose),
	notes: Schema.optionalKey(
		Schema.OptionFromNullOr(
			Schema.String.annotate({
				description: "Omit to keep the current notes. Pass null to clear them.",
			}),
		),
	),
	failureReason: Schema.optionalKey(
		Schema.OptionFromNullOr(
			Schema.String.annotate({
				description:
					"Why the print failed, in plain words. Omit to keep the current reason. Pass null to clear it.",
			}),
		),
	),
	leftNozzleKey: Schema.optionalKey(
		Schema.OptionFromNullOr(
			NozzleKey.annotate({
				description:
					"The key of the nozzle that was on the left, the direct drive, when the print started. Omit to keep the current one. Pass null when it is unknown.",
			}),
		),
	),
	rightNozzleKey: Schema.optionalKey(
		Schema.OptionFromNullOr(
			NozzleKey.annotate({
				description:
					"The key of the nozzle that was on the right, the bowden, when the print started. Omit to keep the current one. Pass null when it is unknown.",
			}),
		),
	),
	bedKey: Schema.optionalKey(
		Schema.OptionFromNullOr(
			BedKey.annotate({
				description:
					"The key of the build plate that was on the printer when the print started. Omit to keep the current one. Pass null when it is unknown.",
			}),
		),
	),
})

export const AssistantUpdatePrintJobInput = Schema.Struct({
	id: PrintJobId,
	...AssistantPrintJobChanges.fields,
})

export const UpdatePrintJobChanges = Schema.Struct({
	...AssistantPrintJobChanges.fields,
	outcome: Schema.optionalKey(PrintOutcome),
	startedAt: Schema.optionalKey(Moment),
	finishedAt: Schema.optionalKey(Schema.OptionFromNullOr(Moment)),
	minutes: Schema.optionalKey(Schema.OptionFromNullOr(PrintMinutes)),
	filaments: Schema.optionalKey(
		Schema.Array(CorrectedUsage)
			.annotate({
				description:
					"Every spool the job used and its grams, each spool once. It replaces the stored list.",
			})
			.check(
				Schema.makeFilter(
					(usages: ReadonlyArray<{ readonly spoolId: string }>) =>
						new Set(usages.map((usage) => usage.spoolId)).size === usages.length,
					{ expected: "each spool listed once" },
				),
			),
	),
	changeSpoolWeights: Schema.optionalKey(
		Schema.Boolean.annotate({
			description:
				"Whether changed grams also move the spool weights. Defaults to true on every request. Send false when the spool was weighed after the print.",
		}),
	),
	// A correction can only say that nothing is missing any more.
	needsReview: Schema.optionalKey(Schema.Literal(false)),
})

export const UpdatePrintJobInput = Schema.Struct({
	id: PrintJobId,
	...UpdatePrintJobChanges.fields,
})
export type UpdatePrintJobInput = typeof UpdatePrintJobInput.Type

const setupPatch = (input: UpdatePrintJobInput) =>
	Effect.gen(function* () {
		const { leftNozzleKey, rightNozzleKey, bedKey } = input

		return {
			...(leftNozzleKey === undefined
				? {}
				: { leftNozzleId: yield* resolvePrintNozzle("left-nozzle", leftNozzleKey) }),
			...(rightNozzleKey === undefined
				? {}
				: { rightNozzleId: yield* resolvePrintNozzle("right-nozzle", rightNozzleKey) }),
			...(bedKey === undefined ? {} : { bedId: yield* resolvePrintBed(bedKey) }),
		}
	})

// The print as it will be: what was sent over what is stored.
const corrected = (job: PrintJobRecord, input: UpdatePrintJobInput) =>
	Effect.gen(function* () {
		const setup = yield* setupPatch(input)
		const after: CorrectablePrint = {
			outcome: input.outcome ?? job.outcome,
			purpose: input.purpose ?? job.purpose,
			startedAt: input.startedAt ?? job.startedAt,
			finishedAt: input.finishedAt ?? job.finishedAt,
			minutes: input.minutes ?? job.minutes,
			notes: input.notes ?? job.notes,
			failureReason: input.failureReason ?? job.failureReason,
			needsReview: input.needsReview ?? job.needsReview,
			leftNozzleId: setup.leftNozzleId ?? job.leftNozzleId,
			rightNozzleId: setup.rightNozzleId ?? job.rightNozzleId,
			bedId: setup.bedId ?? job.bedId,
			leftNozzleKey: input.leftNozzleKey ?? job.leftNozzleKey,
			rightNozzleKey: input.rightNozzleKey ?? job.rightNozzleKey,
			bedKey: input.bedKey ?? job.bedKey,
			filaments:
				input.filaments?.map(({ spoolId, grams }) => ({ spoolId, grams: storedGrams(grams) })) ??
				job.filaments,
		}

		return after
	})

const requireEndAfterStart = (job: PrintJobRecord, after: CorrectablePrint) =>
	Effect.gen(function* () {
		const timesChanged = fieldChanges(job, after).some(
			(change) => change.field === "startedAt" || change.field === "finishedAt",
		)

		// Times that were already recorded the wrong way round do not stop another field from being corrected.
		if (!timesChanged || Option.isNone(after.finishedAt)) return

		const finishedAt = after.finishedAt.value

		if (finishedAt.getTime() < after.startedAt.getTime()) {
			return yield* new PrintEndsBeforeStart({ startedAt: after.startedAt, finishedAt })
		}
	})

// The items of a print that a correction makes successful and that never was: what one more run of its plate finishes.
const itemsFromPlate = (job: PrintJobRecord, purpose: PrintPurpose) =>
	Effect.gen(function* () {
		const match = yield* matchPrintedPlate(job.plate, job.designId)

		if (!PlateMatch.$is("Matched")(match)) {
			const notices: ReadonlyArray<PrintJobNotice> = [{ _tag: "ItemsUnknown" }]

			return { outputs: [], plateId: job.plateId, notices }
		}

		const { plate } = match
		const finished = yield* readPlateOutputs(plate, { forStock: purpose === "stock" })
		const outputs = plate.outputs.flatMap((listed) =>
			finished
				.filter((output) => output.productId === listed.productId)
				.map(({ quantity }) => ({ ...listed, quantity })),
		)

		return { outputs, plateId: Option.some(plate.id), notices: [] }
	})

// Only a successful print has finished items, so a result that crosses that line sets them aside or brings them back.
const correctedItems = (job: PrintJobRecord, after: CorrectablePrint) =>
	Effect.gen(function* () {
		const unchanged = { outputs: job.outputs, plateId: job.plateId, notices: [] }
		const wasSuccess = job.outcome === "success"

		if (wasSuccess === (after.outcome === "success")) return unchanged

		if (wasSuccess) return { ...unchanged, outputs: [] }

		const edits = yield* PrintJobEditRepository
		const setAside = itemsSetAside(yield* edits.findByPrintJob(job.id))

		if (Option.isSome(setAside)) return { ...unchanged, outputs: setAside.value }

		return yield* itemsFromPlate(job, after.purpose)
	})

const movementNote = (job: PrintJobRecord, after: CorrectablePrint) =>
	[
		...(job.outcome === after.outcome
			? []
			: [`The job's result changed from ${job.outcome} to ${after.outcome}.`]),
		...(job.purpose === after.purpose
			? []
			: [`The job's purpose changed from ${job.purpose} to ${after.purpose}.`]),
	].join(" ")

// Movements are only ever added: these bring the job's net printed stock to what its result and purpose now call for.
const planStock = (
	job: PrintJobRecord,
	after: CorrectablePrint,
	outputs: PrintJobRecord["outputs"],
) =>
	Effect.gen(function* () {
		const stock = yield* StockRepository

		// An unchanged result and purpose move nothing, so an old job keeps the movements it was recorded with.
		if (job.outcome === after.outcome && job.purpose === after.purpose) return []

		const printed = yield* stock.findMovements({ printJobId: job.id, reason: "printed" })
		const corrections = stockCorrections({ purpose: after.purpose, outputs }, printed)
		const counted = (yield* Effect.forEach(corrections, ({ productId }) =>
			stock.findStock({ productId }),
		)).flat()
		const shortages = stockShortages(corrections, counted)

		if (shortages.length > 0) {
			return yield* new StockAlreadyGone({ shortages })
		}

		return corrections.flatMap((correction) =>
			counted
				.filter((row) => row.productId === correction.productId)
				.map(({ productSku }) => ({ ...correction, productSku })),
		)
	})

// Every job locks its spools in the same order, so a correction and a recording cannot deadlock on each other. The unchanged ones are locked too, because rewriting the job's grams refers to each of them.
const planSpools = (
	job: PrintJobRecord,
	after: CorrectablePrint,
	{ changeWeights }: { readonly changeWeights: boolean },
) =>
	Effect.gen(function* () {
		const spools = yield* SpoolRepository
		const moved = gramsMoved(job.filaments, after.filaments)
		const weights: Array<SpoolWeightChange> = []
		const notices: Array<PrintJobNotice> = []

		if (moved.length === 0) return { moved, weights, notices }

		const used = new Set(job.filaments.map((usage) => usage.spoolId))
		const locked = new Map(
			yield* Effect.forEach(
				Array.from(
					new Set([...job.filaments, ...after.filaments].map((usage) => usage.spoolId)),
				).toSorted((a, b) => a.localeCompare(b)),
				(id) =>
					Effect.gen(function* () {
						const found = yield* spools.findForUpdate(id)

						// A spool the job already used may since have been deleted, but a new one has to exist.
						if (Option.isNone(found) && !used.has(id)) {
							return yield* new SpoolNotFound({ id })
						}

						return [id, found] as const
					}),
			),
		)

		if (!changeWeights) {
			notices.push({ _tag: "SpoolWeightsKept" })

			return { moved, weights, notices }
		}

		for (const { spoolId, takenGrams } of moved) {
			const spool = Option.flatten(Option.fromUndefinedOr(locked.get(spoolId)))

			if (Option.isNone(spool)) {
				notices.push({ _tag: "SpoolDeleted", spoolId })
				continue
			}

			const shift = shiftSpool(spool.value, takenGrams)

			weights.push(...Option.toArray(shift.weight))
			notices.push(...shift.notices)
		}

		return { moved, weights, notices }
	})

// Runs inside one transaction, so the print, the spool weights, the stock and the history change together or not at all. The queue lock keeps a run being recorded from counting plate runs while one changes, and the row lock keeps two corrections of one job apart.
const correct = (input: UpdatePrintJobInput) =>
	Effect.gen(function* () {
		const printJobs = yield* PrintJobRepository
		const queue = yield* QueueRepository
		const spools = yield* SpoolRepository
		const stock = yield* StockRepository
		const edits = yield* PrintJobEditRepository
		const ids = yield* IdGenerator
		const actor = yield* CurrentActor
		const { id } = input

		yield* queue.lock()

		const found = yield* printJobs.findForUpdate(id)

		if (Option.isNone(found)) {
			return yield* new PrintJobNotFound({ id })
		}

		const job = found.value

		if (job.updatedAt.getTime() !== input.seenUpdatedAt.getTime()) {
			return yield* new PrintJobChanged({ id })
		}

		const after = yield* corrected(job, input)
		const changes = fieldChanges(job, after)

		if (changes.length === 0) return { job, edit: Option.none<PrintJobEdit>() }

		yield* requireEndAfterStart(job, after)

		const items = yield* correctedItems(job, after)
		const stockPlan = yield* planStock(job, after, items.outputs)
		const spoolPlan = yield* planSpools(job, after, {
			changeWeights: input.changeSpoolWeights ?? true,
		})
		const crossedSuccess = (job.outcome === "success") !== (after.outcome === "success")
		// A queue entry is only ever advanced by a print that names a plate.
		const queueNotices: ReadonlyArray<PrintJobNotice> =
			job.outcome !== after.outcome && Option.isSome(job.plate) ? [{ _tag: "QueueUnchanged" }] : []
		const at = DateTime.toDateUtc(yield* DateTime.now)

		yield* printJobs.update(id, {
			startedAt: after.startedAt,
			finishedAt: after.finishedAt,
			minutes: after.minutes,
			outcome: after.outcome,
			purpose: after.purpose,
			failureReason: after.failureReason,
			notes: after.notes,
			needsReview: after.needsReview,
			plateId: items.plateId,
			leftNozzleId: after.leftNozzleId,
			rightNozzleId: after.rightNozzleId,
			bedId: after.bedId,
			...(spoolPlan.moved.length === 0 ? {} : { filaments: after.filaments }),
			...(crossedSuccess ? { outputs: items.outputs } : {}),
		})

		const movements = yield* Effect.forEach(stockPlan, ({ productId, quantity }) =>
			ids.nextId().pipe(
				Effect.map((movementId) => ({
					id: StockMovementId.make(movementId),
					productId,
					quantity,
					reason: "printed" as const,
					printJobId: Option.some(id),
					orderId: Option.none(),
					at,
					notes: Option.some(movementNote(job, after)),
				})),
			),
		)

		yield* stock.insert(movements)

		yield* Effect.forEach(
			spoolPlan.weights,
			({ spoolId, toGrams }) => spools.update(spoolId, { remainingGrams: toGrams }),
			{ discard: true },
		)

		const stockChanges: ReadonlyArray<PrintStockChange> = stockPlan.map(
			({ productSku, quantity }) => ({ productSku, quantity }),
		)
		const edit = new PrintJobEdit({
			id: PrintJobEditId.make(yield* ids.nextId()),
			printJobId: id,
			actor: actor.name,
			at,
			changes: [
				...changes,
				...(crossedSuccess
					? [{ field: "items" as const, from: job.outputs, to: items.outputs }]
					: []),
			],
			spoolWeights: spoolPlan.weights,
			stock: stockChanges,
			notices: [...items.notices, ...spoolPlan.notices, ...queueNotices],
		})

		yield* edits.insert(edit)

		const changed = yield* printJobs.findById(id)

		if (Option.isNone(changed)) {
			return yield* new DbError({ cause: "the changed print job could not be read back" })
		}

		return { job: changed.value, edit: Option.some(edit) }
	})

export const updatePrintJob = (
	input: UpdatePrintJobInput,
): Effect.Effect<
	CorrectedPrintJob,
	| DbError
	| PrintJobNotFound
	| PrintJobChanged
	| PrintEndsBeforeStart
	| StockAlreadyGone
	| SpoolNotFound
	| NozzleNotFound
	| NozzleDoesNotFit
	| BedNotFound,
	| PrintJobRepository
	| PrintJobEditRepository
	| QueueRepository
	| PlateRepository
	| SpoolRepository
	| StockRepository
	| SettingRepository
	| NozzleRepository
	| BedRepository
	| Transactor
	| IdGenerator
> =>
	Effect.gen(function* () {
		const transactor = yield* Transactor
		const { job, edit } = yield* transactor.run(correct(input))
		const settings = yield* getSettings({})

		return new CorrectedPrintJob({ ...withCosts(job, settings), edit })
	}).pipe(Effect.withSpan("updatePrintJob", { attributes: { "print_job.id": input.id } }))
