import { Array as Arr, DateTime, Effect, Option, Schema } from "effect"
import type { BedNotFound } from "../../domain/models/bed-not-found"
import type { NozzleDoesNotFit } from "../../domain/models/nozzle-does-not-fit"
import type { NozzleNotFound } from "../../domain/models/nozzle-not-found"
import type { PlateRecord } from "../../domain/models/plate"
import type { PlateId } from "../../domain/models/plate-id"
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
import { SetResultLocked } from "../../domain/models/set-result-locked"
import { SpoolId } from "../../domain/models/spool"
import type { SpoolCharge } from "../../domain/models/spool-charge"
import { SpoolNotFound } from "../../domain/models/spool-not-found"
import { StockMovementId } from "../../domain/models/stock"
import { StockAlreadyGone } from "../../domain/models/stock-already-gone"
import { BedKey, Moment, NozzleKey, PositiveGrams } from "../../domain/models/values"
import type { BedRepository } from "../../domain/repositories/bed-repository"
import { DbError } from "../../domain/repositories/db-error"
import type { NozzleRepository } from "../../domain/repositories/nozzle-repository"
import { PlateRepository } from "../../domain/repositories/plate-repository"
import { PrintJobEditRepository } from "../../domain/repositories/print-job-edit-repository"
import { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import { PrintQuestionRepository } from "../../domain/repositories/print-question-repository"
import { QueueRepository } from "../../domain/repositories/queue-repository"
import type { SettingRepository } from "../../domain/repositories/setting-repository"
import { SpoolChargeRepository } from "../../domain/repositories/spool-charge-repository"
import { SpoolRepository } from "../../domain/repositories/spool-repository"
import { StockRepository } from "../../domain/repositories/stock-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { CurrentActor } from "../../domain/services/current-actor"
import { gramsMoved, storedGrams } from "../../domain/services/grams"
import { IdGenerator } from "../../domain/services/id-generator"
import { withCosts } from "../../domain/services/job-cost"
import { matchPlate, PlateMatch } from "../../domain/services/match-plate"
import {
	itemsMoved,
	plateSet,
	type SetRun,
	setStartedAt,
	wayOf,
} from "../../domain/services/plate-set"
import {
	type CorrectablePrint,
	fieldChanges,
	itemsSetAside,
	setProducts,
	stockShortages,
} from "../../domain/services/print-correction"
import { stockCorrections } from "../../domain/services/print-job-stock"
import { mayHaveAdvanced } from "../../domain/services/queue-advanced"
import { correctCharge } from "../../domain/services/spool-charge"
import { getSettings } from "./get-settings"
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
		const filaments =
			input.filaments?.map(({ spoolId, grams }) => ({ spoolId, grams: storedGrams(grams) })) ??
			job.filaments
		// Grams somebody entered are no longer the printer listener's estimate.
		const enteredGrams = gramsMoved(job.filaments, filaments).length > 0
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
			gramsEstimate: enteredGrams ? Option.none() : job.gramsEstimate,
			filaments,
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

// The plate the print ran: the one it points at, or else the one its plate name means.
const printedPlate = (job: PrintJobRecord, plates: ReadonlyArray<PlateRecord>) =>
	Option.match(job.plateId, {
		onSome: (id) => Arr.findFirst(plates, (plate) => plate.id === id),
		onNone: () =>
			Option.flatMap(job.plate, (name) => {
				const match = matchPlate(plates, { name, designId: job.designId })

				return PlateMatch.$is("Matched")(match) ? Option.some(match.plate) : Option.none()
			}),
	})

type Output = PrintJobRecord["outputs"][number]

// A run that holds items of a product made from several plates, with the items it holds once the correction is made.
type SettledRun = { readonly job: PrintJobRecord; readonly outputs: PrintJobRecord["outputs"] }

type SetMove = {
	readonly job: PrintJobRecord
	readonly product: Pick<Output, "productId" | "productSku">
	readonly change: number
}

// A run of a plate is counted in the order it was recorded, and the run that completes a set holds its items. Changing the result of one run can therefore move items between runs of the set, so the items are worked out again for the set as it is after the correction, and only the difference is applied.
const setMoves = (
	job: PrintJobRecord,
	after: CorrectablePrint,
	plates: ReadonlyArray<PlateRecord>,
	plate: Option.Option<PlateRecord>,
	products: ReadonlyArray<Output>,
) =>
	Effect.gen(function* () {
		const printJobs = yield* PrintJobRepository
		const moves: Array<SetMove> = []

		for (const product of products) {
			const way = Option.flatMap(plate, (printed) =>
				Option.fromNullishOr(wayOf(printed, product.productId)),
			)

			if (Option.isNone(way))
				return yield* new SetResultLocked({ productSkus: [product.productSku] })

			const set = plateSet(plates, product.productId, way.value)
			const plateIds = set.map((member) => member.id)
			const recordedFrom = setStartedAt(set, product.productId)
			const quantity =
				set[0]?.outputs.find((output) => output.productId === product.productId)?.quantity ?? 1

			// A run from before the set last grew, or one that cannot be placed in its plates, was never counted with the others.
			const placed =
				Option.exists(plate, (printed) => plateIds.includes(printed.id)) &&
				job.createdAt.getTime() >= recordedFrom.getTime() &&
				(job.outcome !== "success" || Option.exists(job.plateId, (id) => plateIds.includes(id)))

			if (!placed || Option.isNone(plate)) {
				return yield* new SetResultLocked({ productSkus: [product.productSku] })
			}

			const others = (yield* printJobs.findAll({ plateRuns: { plateIds, recordedFrom } })).filter(
				(other) => other.id !== job.id,
			)
			const runOf = (
				record: PrintJobRecord,
				plateId: PlateId,
				result: Pick<CorrectablePrint, "outcome" | "purpose">,
			): SetRun => ({
				id: record.id,
				plateId,
				createdAt: record.createdAt,
				success: result.outcome === "success",
				stock: result.purpose === "stock",
			})
			const recorded = others.flatMap((other) =>
				Option.toArray(Option.map(other.plateId, (plateId) => runOf(other, plateId, other))),
			)
			const was = Option.toArray(Option.map(job.plateId, (plateId) => runOf(job, plateId, job)))
			const moved = itemsMoved(set, product.productId, quantity, {
				before: [...recorded, ...was],
				after: [...recorded, runOf(job, plate.value.id, after)],
			})

			for (const [id, change] of moved) {
				const holder = id === job.id ? job : others.find((other) => other.id === id)

				if (holder !== undefined) moves.push({ job: holder, product, change })
			}
		}

		return moves
	})

// The items a run holds once the moves are applied. A run cannot hold fewer than none.
const movedOutputs = (
	record: PrintJobRecord,
	outputs: PrintJobRecord["outputs"],
	moves: ReadonlyArray<SetMove>,
) =>
	Effect.gen(function* () {
		let settled = outputs

		for (const move of moves.filter((candidate) => candidate.job.id === record.id)) {
			const held =
				settled.find((output) => output.productId === move.product.productId)?.quantity ?? 0
			const quantity = held + move.change

			if (quantity < 0) {
				return yield* new SetResultLocked({ productSkus: [move.product.productSku] })
			}

			settled = [
				...settled.filter((output) => output.productId !== move.product.productId),
				...(quantity === 0 ? [] : [{ ...move.product, quantity }]),
			].toSorted((a, b) => a.productSku.localeCompare(b.productSku))
		}

		return settled
	})

const sameItems = (left: PrintJobRecord["outputs"], right: PrintJobRecord["outputs"]) =>
	left.length === right.length &&
	left.every((item) =>
		right.some((other) => other.productId === item.productId && other.quantity === item.quantity),
	)

// Only a successful print has finished items, so a result that crosses that line sets them aside or brings them back. A change of purpose moves a run in or out of the stock count, so it counts the sets again too. A print that was never successful takes what its plate lists. The items of a product made from several plates are the exception: they follow the sets that are complete, wherever they sit.
const correctedItems = (job: PrintJobRecord, after: CorrectablePrint) =>
	Effect.gen(function* () {
		const noNotices: ReadonlyArray<PrintJobNotice> = []
		const noOthers: ReadonlyArray<SettledRun> = []
		const unchanged = {
			outputs: job.outputs,
			plateId: job.plateId,
			notices: noNotices,
			others: noOthers,
		}
		const wasSuccess = job.outcome === "success"

		const sameResult = wasSuccess === (after.outcome === "success")
		// A successful run that changes its purpose keeps its own items, but the sets it counts in are counted again.
		const purposeMoved = wasSuccess && sameResult && job.purpose !== after.purpose

		if (sameResult && !purposeMoved) return unchanged

		const edits = yield* PrintJobEditRepository
		const repository = yield* PlateRepository
		const setAside = wasSuccess ? Option.none() : itemsSetAside(yield* edits.findByPrintJob(job.id))
		const plates = yield* repository.findAll({})
		const plate = printedPlate(job, plates)
		const listed = Option.match(plate, { onNone: () => [], onSome: (found) => found.outputs })
		const named = [...job.outputs, ...Option.getOrElse(setAside, () => []), ...listed]
		const setSkus = new Set(setProducts(plates, named))
		const inSet = (output: Pick<Output, "productSku">) => setSkus.has(output.productSku)
		const moves = yield* setMoves(
			job,
			after,
			plates,
			plate,
			Arr.dedupeWith(named.filter(inSet), (a, b) => a.productId === b.productId),
		)
		const setItems = yield* movedOutputs(job, job.outputs.filter(inSet), moves)
		const others = yield* Effect.forEach(
			Arr.dedupeWith(
				moves.filter((move) => move.job.id !== job.id).map((move) => move.job),
				(a, b) => a.id === b.id,
			),
			(record) =>
				movedOutputs(record, record.outputs, moves).pipe(
					Effect.map((outputs): SettledRun => ({ job: record, outputs })),
				),
		)
		const movedNotice: ReadonlyArray<PrintJobNotice> =
			moves.length === 0
				? []
				: [
						{
							_tag: "ItemsMoved",
							productSkus: Arr.dedupe(moves.map((move) => move.product.productSku)).toSorted(
								(a, b) => a.localeCompare(b),
							),
						},
					]
		const kept = { ...unchanged, others, notices: movedNotice }

		if (purposeMoved) {
			return { ...kept, outputs: [...job.outputs.filter((item) => !inSet(item)), ...setItems] }
		}

		if (wasSuccess) {
			return { ...kept, outputs: setItems }
		}

		if (Option.isSome(setAside)) {
			return { ...kept, outputs: [...setAside.value.filter((item) => !inSet(item)), ...setItems] }
		}

		if (Option.isNone(plate)) {
			return {
				...kept,
				outputs: setItems,
				notices: [...movedNotice, { _tag: "ItemsUnknown" as const }],
			}
		}

		return {
			...kept,
			outputs: [...plate.value.outputs.filter((item) => !inSet(item)), ...setItems],
			plateId: Option.some(plate.value.id),
		}
	})

// The queue is never changed, so the owner is told when the print may have moved it.
const queueNotices = (job: PrintJobRecord, after: CorrectablePrint) =>
	Effect.gen(function* () {
		const queue = yield* QueueRepository
		const plates = yield* PlateRepository
		const unmoved: ReadonlyArray<PrintJobNotice> = []
		const unchanged: ReadonlyArray<PrintJobNotice> = [{ _tag: "QueueUnchanged" }]

		// An entry is only ever advanced by a print that names a plate.
		if (job.outcome === after.outcome || Option.isNone(job.plate)) return unmoved

		const plate = printedPlate(job, yield* plates.findAll({ name: job.plate.value }))
		const runs = yield* queue.findRuns({
			printJobId: job.id,
			plateId: Option.orElse(job.plateId, () => Option.map(plate, (found) => found.id)),
		})

		return mayHaveAdvanced(job, runs) ? unchanged : unmoved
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

// Movements are only ever added: these bring the net printed stock of each affected job to what its result and purpose now call for. A run of a set can gain items while another loses them, so the stock that must still be there is checked for each product over all the jobs together.
const planStock = (
	job: PrintJobRecord,
	after: CorrectablePrint,
	items: {
		readonly outputs: PrintJobRecord["outputs"]
		readonly others: ReadonlyArray<SettledRun>
	},
) =>
	Effect.gen(function* () {
		const stock = yield* StockRepository
		const resultChanged = job.outcome !== after.outcome || job.purpose !== after.purpose
		const affected = [
			// An unchanged result and purpose move nothing, so an old job keeps the movements it was recorded with.
			...(resultChanged
				? [{ job, purpose: after.purpose, outputs: items.outputs, note: movementNote(job, after) }]
				: []),
			...items.others.map((other) => ({
				job: other.job,
				purpose: other.job.purpose,
				outputs: other.outputs,
				note: "A run of the same set changed its result, so the finished items moved between its runs.",
			})),
		]
		const planned = yield* Effect.forEach(affected, (entry) =>
			Effect.gen(function* () {
				const printed = yield* stock.findMovements({ printJobId: entry.job.id, reason: "printed" })

				return {
					...entry,
					corrections: stockCorrections(
						{ purpose: entry.purpose, outputs: entry.outputs },
						printed,
					),
				}
			}),
		)
		const corrections = planned.flatMap((entry) => entry.corrections)
		const totals = Arr.dedupe(corrections.map((correction) => correction.productId)).map(
			(productId) => ({
				productId,
				quantity: corrections
					.filter((correction) => correction.productId === productId)
					.reduce((sum, correction) => sum + correction.quantity, 0),
			}),
		)
		const counted = (yield* Effect.forEach(totals, ({ productId }) =>
			stock.findStock({ productId }),
		)).flat()
		const shortages = stockShortages(totals, counted)

		if (shortages.length > 0) {
			return yield* new StockAlreadyGone({ shortages })
		}

		return planned.flatMap((entry) =>
			entry.corrections.flatMap((correction) =>
				counted
					.filter((row) => row.productId === correction.productId)
					.map(({ productSku }) => ({
						...correction,
						productSku,
						printJobId: entry.job.id,
						note: entry.note,
					})),
			),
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
		const charges = yield* SpoolChargeRepository
		const moved = gramsMoved(job.filaments, after.filaments)
		const weights: Array<SpoolWeightChange> = []
		const corrected: Array<SpoolCharge> = []
		const notices: Array<PrintJobNotice> = []

		if (moved.length === 0) return { moved, weights, charges: corrected, notices }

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

		const stored = yield* charges.findByPrintJob(job.id)

		if (!changeWeights) {
			notices.push({ _tag: "SpoolWeightsKept" })
		}

		for (const change of moved) {
			const { spoolId } = change
			const spool = Option.flatten(Option.fromUndefinedOr(locked.get(spoolId)))

			if (Option.isNone(spool)) {
				if (changeWeights) {
					notices.push({ _tag: "SpoolDeleted", spoolId })
				}

				continue
			}

			const correction = correctCharge({
				spool: spool.value,
				moved: change,
				stored: Arr.findFirst(stored, (charge) => charge.spoolId === spoolId),
				changeWeight: changeWeights,
			})

			corrected.push(correction.charge)
			weights.push(...Option.toArray(correction.weight))
			notices.push(...correction.notices)
		}

		return { moved, weights, charges: corrected, notices }
	})

// Runs inside one transaction, so the print, the spool weights, the stock and the history change together or not at all. The queue lock keeps a run being recorded from counting plate runs while one changes, and the row lock keeps two corrections of one job apart.
export const correctPrintJob = (input: UpdatePrintJobInput) =>
	Effect.gen(function* () {
		const printJobs = yield* PrintJobRepository
		const queue = yield* QueueRepository
		const spools = yield* SpoolRepository
		const stock = yield* StockRepository
		const edits = yield* PrintJobEditRepository
		const charges = yield* SpoolChargeRepository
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
		const stockPlan = yield* planStock(job, after, items)
		const spoolPlan = yield* planSpools(job, after, {
			changeWeights: input.changeSpoolWeights ?? true,
		})
		const itemsChanged =
			(job.outcome === "success") !== (after.outcome === "success") ||
			!sameItems(job.outputs, items.outputs)
		const queueLeftAlone = yield* queueNotices(job, after)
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
			gramsEstimate: after.gramsEstimate,
			plateId: items.plateId,
			leftNozzleId: after.leftNozzleId,
			rightNozzleId: after.rightNozzleId,
			bedId: after.bedId,
			...(spoolPlan.moved.length === 0 ? {} : { filaments: after.filaments }),
			...(itemsChanged ? { outputs: items.outputs } : {}),
		})

		yield* Effect.forEach(
			items.others,
			(other) => printJobs.update(other.job.id, { outputs: other.outputs }),
			{ discard: true },
		)

		const movements = yield* Effect.forEach(
			stockPlan,
			({ productId, quantity, printJobId, note }) =>
				ids.nextId().pipe(
					Effect.map((movementId) => ({
						id: StockMovementId.make(movementId),
						productId,
						quantity,
						reason: "printed" as const,
						printJobId: Option.some(printJobId),
						orderId: Option.none(),
						at,
						notes: Option.some(note),
					})),
				),
		)

		yield* stock.insert(movements)

		yield* Effect.forEach(
			spoolPlan.weights,
			({ spoolId, toGrams }) => spools.update(spoolId, { remainingGrams: toGrams }),
			{ discard: true },
		)

		yield* charges.save(id, spoolPlan.charges)

		const stockChangesOf = (jobId: PrintJobId): ReadonlyArray<PrintStockChange> =>
			stockPlan
				.filter((row) => row.printJobId === jobId)
				.map(({ productSku, quantity }) => ({ productSku, quantity }))
		const edit = new PrintJobEdit({
			id: PrintJobEditId.make(yield* ids.nextId()),
			printJobId: id,
			actor: actor.name,
			at,
			changes: [
				...changes,
				...(itemsChanged
					? [{ field: "items" as const, from: job.outputs, to: items.outputs }]
					: []),
			],
			spoolWeights: spoolPlan.weights,
			stock: stockChangesOf(id),
			notices: [...items.notices, ...spoolPlan.notices, ...queueLeftAlone],
		})

		yield* edits.insert(edit)

		yield* Effect.forEach(
			items.others,
			(other) =>
				Effect.gen(function* () {
					const sibling = new PrintJobEdit({
						id: PrintJobEditId.make(yield* ids.nextId()),
						printJobId: other.job.id,
						actor: actor.name,
						at,
						changes: [{ field: "items", from: other.job.outputs, to: other.outputs }],
						spoolWeights: [],
						stock: stockChangesOf(other.job.id),
						notices: items.notices,
					})

					yield* edits.insert(sibling)
				}),
			{ discard: true },
		)

		const changed = yield* printJobs.findById(id)

		if (Option.isNone(changed)) {
			return yield* new DbError({ cause: "the changed print job could not be read back" })
		}

		return { job: changed.value, edit: Option.some(edit) }
	})

// A result changed by hand answers the question about the print, and wins over an alert link tapped later. The question's row is locked before the queue, in the same order as an answer, so the two cannot wait on each other.
const correctByHand = (input: UpdatePrintJobInput) =>
	Effect.gen(function* () {
		const questions = yield* PrintQuestionRepository
		const actor = yield* CurrentActor
		const { id } = input

		const asked = yield* questions.findForUpdate(id)
		const corrected = yield* correctPrintJob(input)
		const resultChanged = Option.exists(corrected.edit, (edit) =>
			edit.changes.some((change) => change.field === "outcome"),
		)

		if (resultChanged && Option.exists(asked, (question) => Option.isNone(question.answeredAt))) {
			yield* questions.answer(id, {
				answer: corrected.job.outcome === "success" ? "good" : "failed",
				by: actor.name,
				at: DateTime.toDateUtc(yield* DateTime.now),
			})
		}

		return corrected
	})

export const updatePrintJob = (
	input: UpdatePrintJobInput,
): Effect.Effect<
	CorrectedPrintJob,
	| DbError
	| PrintJobNotFound
	| PrintJobChanged
	| PrintEndsBeforeStart
	| SetResultLocked
	| StockAlreadyGone
	| SpoolNotFound
	| NozzleNotFound
	| NozzleDoesNotFit
	| BedNotFound,
	| PrintJobRepository
	| PrintJobEditRepository
	| PrintQuestionRepository
	| QueueRepository
	| PlateRepository
	| SpoolRepository
	| SpoolChargeRepository
	| StockRepository
	| SettingRepository
	| NozzleRepository
	| BedRepository
	| Transactor
	| IdGenerator
> =>
	Effect.gen(function* () {
		const transactor = yield* Transactor
		const { job, edit } = yield* transactor.run(correctByHand(input))
		const settings = yield* getSettings({})

		return new CorrectedPrintJob({ ...withCosts(job, settings), edit })
	}).pipe(Effect.withSpan("updatePrintJob", { attributes: { "print_job.id": input.id } }))
