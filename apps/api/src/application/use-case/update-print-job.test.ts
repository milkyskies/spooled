import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer, Option, Schema } from "effect"
import { DesignId } from "../../domain/models/design"
import { FilamentId } from "../../domain/models/filament"
import type { NozzleId } from "../../domain/models/nozzle"
import { PlateRecord } from "../../domain/models/plate"
import { PlateId } from "../../domain/models/plate-id"
import {
	type GramsEstimate,
	PrintJobRecord,
	type PrintOutcome,
} from "../../domain/models/print-job"
import type { PrintJobEdit } from "../../domain/models/print-job-edit"
import { PrintJobId } from "../../domain/models/print-job-id"
import { ProductId } from "../../domain/models/product"
import { Spool, SpoolId, type SpoolStatus } from "../../domain/models/spool"
import type { SpoolCharge } from "../../domain/models/spool-charge"
import { ProductStock, StockMovement, StockMovementId } from "../../domain/models/stock"
import {
	BedKey,
	CalendarDate,
	FilamentKey,
	Grams,
	NozzleKey,
	PositiveGrams,
	Sku,
	Slug,
	Yen,
} from "../../domain/models/values"
import { PlateRepository } from "../../domain/repositories/plate-repository"
import { PrintJobEditRepository } from "../../domain/repositories/print-job-edit-repository"
import { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import { PrintQuestionRepository } from "../../domain/repositories/print-question-repository"
import { QueueRepository, type QueueRun } from "../../domain/repositories/queue-repository"
import { SettingRepository } from "../../domain/repositories/setting-repository"
import { SpoolChargeRepository } from "../../domain/repositories/spool-charge-repository"
import { SpoolRepository } from "../../domain/repositories/spool-repository"
import { StockRepository } from "../../domain/repositories/stock-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { CurrentActor } from "../../domain/services/current-actor"
import { IdGenerator } from "../../domain/services/id-generator"
import { adjustSpool } from "./adjust-spool"
import { bed, makeFittedLive, makeFittedStore, nozzle } from "./in-memory-fitted"
import {
	AssistantUpdatePrintJobInput,
	UpdatePrintJobInput,
	updatePrintJob,
} from "./update-print-job"

const uuid = (suffix: number) => `01902d4e-7a1c-7c3f-bf2a-${suffix.toString().padStart(12, "0")}`

const jobId = PrintJobId.make(uuid(1))
const clipId = ProductId.make(uuid(11))
const hookId = ProductId.make(uuid(12))
const whiteId = SpoolId.make(uuid(21))
const blackId = SpoolId.make(uuid(22))
const goneId = SpoolId.make(uuid(23))
const plateId = PlateId.make(uuid(31))
const designId = DesignId.make(uuid(41))

const skus = new Map([
	[clipId, Sku.make("CLIP")],
	[hookId, Sku.make("HOOK")],
])

const clip = (quantity: number) => ({ productId: clipId, productSku: Sku.make("CLIP"), quantity })
const hook = (quantity: number) => ({ productId: hookId, productSku: Sku.make("HOOK"), quantity })

const used = (spoolId: SpoolId, grams: number) => ({
	spoolId,
	filamentKey: FilamentKey.make("petg"),
	grams: PositiveGrams.make(grams),
	spoolPriceYen: Yen.make(2000),
	spoolNetGrams: PositiveGrams.make(1000),
})

const spool = (id: SpoolId, remainingGrams: number, status: SpoolStatus = "open") =>
	new Spool({
		id,
		filamentId: FilamentId.make(uuid(51)),
		shop: "Amazon",
		purchasedOn: CalendarDate.make("2026-11-20"),
		priceYen: Yen.make(2000),
		netGrams: PositiveGrams.make(1000),
		remainingGrams: Grams.make(remainingGrams),
		status,
		notes: Option.none(),
		createdAt: new Date(0),
		updatedAt: new Date(0),
	})

const printed = (fields: Partial<PrintJobRecord> = {}) =>
	new PrintJobRecord({
		id: jobId,
		startedAt: new Date("2026-12-01T10:00:00Z"),
		finishedAt: Option.some(new Date("2026-12-01T12:00:00Z")),
		minutes: Option.some(120),
		plate: Option.none(),
		designId: Option.none(),
		designSlug: Option.none(),
		outcome: "success",
		purpose: "stock",
		failureReason: Option.none(),
		notes: Option.none(),
		source: "manual",
		printerJobId: Option.none(),
		needsReview: false,
		reviewNote: Option.none(),
		gramsEstimate: Option.none(),
		plateId: Option.none(),
		filaments: [used(whiteId, 38)],
		outputs: [clip(4), hook(1)],
		plateOutputs: [],
		leftNozzleId: Option.none(),
		rightNozzleId: Option.none(),
		bedId: Option.none(),
		leftNozzleKey: Option.none(),
		rightNozzleKey: Option.none(),
		bedKey: Option.none(),
		createdAt: new Date(0),
		updatedAt: new Date(0),
		...fields,
	})

// A job that did not succeed has no finished items.
const unsuccessful = (outcome: PrintOutcome, fields: Partial<PrintJobRecord> = {}) =>
	printed({ outcome, outputs: [], ...fields })

const movement = (productId: ProductId, quantity: number, index: number) =>
	new StockMovement({
		id: StockMovementId.make(uuid(600 + index)),
		productId,
		productSku: skus.get(productId) ?? Sku.make("OTHER"),
		quantity,
		reason: "printed",
		printJobId: Option.some(jobId),
		orderId: Option.none(),
		at: new Date(0),
		notes: Option.none(),
		createdAt: new Date(0),
		updatedAt: new Date(0),
	})

const sold = (productId: ProductId, quantity: number, index: number) =>
	new StockMovement({
		...movement(productId, -quantity, index),
		reason: "sold",
		printJobId: Option.none(),
	})

const direct = nozzle(901, "direct-04", { fits: "left" })
const bowden = nozzle(902, "bowden-06", { diameterMm: 0.6, fits: "right" })
const textured = bed(903, "textured")

const clipPlate = new PlateRecord({
	id: plateId,
	designId,
	designSlug: Slug.make("clips"),
	name: "clips",
	minutes: Option.none(),
	notes: Option.none(),
	nozzleDiameterMm: Option.none(),
	bedType: Option.none(),
	slice: Option.none(),
	outputsChangedAt: Option.none(),
	createdAt: new Date(0),
	updatedAt: new Date(0),
	outputs: [{ ...clip(4), way: 1 }],
	filaments: [],
})

const recordedAt = new Date("2026-12-01T12:00:00Z")
const before = new Date("2026-12-01T09:00:00Z")
const after = new Date("2026-12-01T15:00:00Z")

// A run that nothing has finished.
const waiting: QueueRun = { createdAt: before, finishedBy: Option.none() }

const finishedBy = (id: PrintJobId, createdAt: Date): QueueRun => ({
	createdAt: before,
	finishedBy: Option.some({ id, createdAt }),
})

const nozzleKey = (id: NozzleId) => (id === direct.id ? direct.key : bowden.key)

type Setup = {
	readonly job?: PrintJobRecord
	// Defaults to the movements that recording the job would have written.
	readonly movements?: ReadonlyArray<StockMovement>
	readonly spools?: ReadonlyArray<Spool>
	readonly plates?: ReadonlyArray<PlateRecord>
	// The queue entries of the plate the job printed.
	readonly runs?: ReadonlyArray<QueueRun>
}

const recordedMovements = (job: PrintJobRecord) =>
	job.purpose === "stock"
		? job.outputs.map((output, index) => movement(output.productId, output.quantity, index))
		: []

const makeStore = ({ job = printed(), movements, spools, plates = [], runs = [] }: Setup = {}) => {
	const edits: Array<PrintJobEdit> = []
	const locks: Array<string> = []
	const charges = new Map<SpoolId, SpoolCharge>()
	const stored: Array<PlateRecord> = [...plates]

	return {
		job,
		movements: [...(movements ?? recordedMovements(job))],
		spools: new Map(
			(spools ?? [spool(whiteId, 500), spool(blackId, 200, "sealed")]).map((s) => [s.id, s]),
		),
		plates: stored,
		runs,
		edits,
		charges,
		writes: 0,
		locks,
	}
}

type Store = ReturnType<typeof makeStore>

const unused = () => Effect.die("not used")

const quantityOf = (store: Store, productId: ProductId) =>
	store.movements
		.filter((stored) => stored.productId === productId)
		.reduce((sum, stored) => sum + stored.quantity, 0)

const inStock = (store: Store) => [quantityOf(store, clipId), quantityOf(store, hookId)]

const left = (store: Store, id: SpoolId) => store.spools.get(id)?.remainingGrams

const makeTestLive = (store: Store) => {
	let nextId = 100

	return Layer.mergeAll(
		makeFittedLive(makeFittedStore([direct, bowden], [textured])),
		Layer.succeed(IdGenerator, { nextId: () => Effect.sync(() => uuid(++nextId)) }),
		Layer.succeed(Transactor, { run: (effect) => effect }),
		Layer.succeed(SettingRepository, { findStored: () => Effect.succeed({}), save: unused }),
		Layer.succeed(QueueRepository, {
			lock: () => Effect.sync(() => void store.locks.push("queue")),
			findActive: unused,
			findById: unused,
			findRuns: ({ printJobId, plateId: ofPlate }) =>
				Effect.sync(() =>
					store.runs.filter(
						(run) =>
							Option.isSome(ofPlate) ||
							Option.exists(run.finishedBy, (finishing) => finishing.id === printJobId),
					),
				),
			insert: unused,
			update: unused,
		}),
		Layer.succeed(PlateRepository, {
			findAll: ({ name }) =>
				Effect.succeed(store.plates.filter((plate) => name === undefined || plate.name === name)),
			findById: unused,
			insert: unused,
			update: unused,
			remove: unused,
			hasPrintJobs: unused,
			hasQueueEntries: unused,
		}),
		Layer.succeed(PrintJobRepository, {
			countPlateRuns: () => Effect.succeed(new Map()),
			findAll: ({ plateRuns }) =>
				Effect.sync(() =>
					plateRuns !== undefined &&
					Option.exists(store.job.plateId, (id) => plateRuns.plateIds.includes(id)) &&
					store.job.createdAt.getTime() >= plateRuns.recordedFrom.getTime()
						? [store.job]
						: [],
				),
			findById: (id) =>
				Effect.sync(() => Option.liftPredicate(store.job, (stored) => stored.id === id)),
			findForUpdate: (id) =>
				Effect.sync(() => {
					store.locks.push("job")

					return Option.liftPredicate(store.job, (stored) => stored.id === id)
				}),
			findByPrinterJobId: unused,
			insert: unused,
			update: (_id, { filaments, outputs, ...patch }) =>
				Effect.sync(() => {
					store.writes += 1
					const next = { ...store.job, ...patch }

					store.job = new PrintJobRecord({
						...next,
						// The database reads each key back through its id.
						leftNozzleKey: Option.map(next.leftNozzleId, nozzleKey),
						rightNozzleKey: Option.map(next.rightNozzleId, nozzleKey),
						bedKey: Option.map(next.bedId, () => textured.key),
						filaments:
							filaments?.map(({ spoolId, grams }) => used(spoolId, grams)) ?? store.job.filaments,
						outputs:
							outputs?.map(({ productId, quantity }) => ({
								productId,
								productSku: skus.get(productId) ?? Sku.make("OTHER"),
								quantity,
							})) ?? store.job.outputs,
						updatedAt: new Date(store.job.updatedAt.getTime() + 1),
					})
				}),
		}),
		Layer.succeed(PrintQuestionRepository, {
			insert: unused,
			find: unused,
			findForUpdate: () => Effect.succeed(Option.none()),
			tokenOf: unused,
			findOpen: unused,
			answer: unused,
		}),
		Layer.succeed(PrintJobEditRepository, {
			findByPrintJob: () => Effect.sync(() => store.edits.toReversed()),
			insert: (edit) => Effect.sync(() => void store.edits.push(edit)),
		}),
		Layer.succeed(SpoolChargeRepository, {
			findByPrintJob: () => Effect.sync(() => Array.from(store.charges.values())),
			save: (_id, saved) =>
				Effect.sync(() => {
					for (const charge of saved) {
						store.charges.set(charge.spoolId, charge)
					}
				}),
			settle: (spoolId, ceilingGrams) =>
				Effect.sync(() => {
					if (!store.charges.has(spoolId)) return

					const recorded = store.job.filaments.find((usage) => usage.spoolId === spoolId)

					store.charges.set(spoolId, { spoolId, takenGrams: recorded?.grams ?? 0, ceilingGrams })
				}),
		}),
		Layer.succeed(SpoolRepository, {
			findById: () => Effect.die("not used"),
			findAll: unused,
			findForUpdate: (id) =>
				Effect.sync(() => {
					store.locks.push(id)

					return Option.fromUndefinedOr(store.spools.get(id))
				}),
			insert: unused,
			update: (id, patch) =>
				Effect.sync(() => {
					const found = Option.fromUndefinedOr(store.spools.get(id))
					const changed = Option.map(
						found,
						(stored) =>
							new Spool({
								...stored,
								remainingGrams: patch.remainingGrams ?? stored.remainingGrams,
								status: patch.status ?? stored.status,
							}),
					)

					Option.map(changed, (next) => store.spools.set(id, next))

					return changed
				}),
		}),
		Layer.succeed(StockRepository, {
			findMovements: ({ printJobId, reason }) =>
				Effect.sync(() =>
					store.movements.filter(
						(stored) =>
							stored.reason === reason && Option.getOrUndefined(stored.printJobId) === printJobId,
					),
				),
			findStock: ({ productId }) =>
				Effect.sync(() =>
					Array.from(skus, ([id, productSku]) => ({ id, productSku }))
						.filter(({ id }) => productId === undefined || id === productId)
						.map(
							({ id, productSku }) =>
								new ProductStock({
									productId: id,
									productSku,
									productName: productSku,
									quantity: quantityOf(store, id),
								}),
						),
				),
			insert: (added) =>
				Effect.sync(() => {
					store.movements.push(
						...added.map(
							(stored) =>
								new StockMovement({
									...stored,
									productSku: skus.get(stored.productId) ?? Sku.make("OTHER"),
									createdAt: new Date(0),
									updatedAt: new Date(0),
								}),
						),
					)
				}),
		}),
	)
}

type Changes = Omit<UpdatePrintJobInput, "id" | "seenUpdatedAt">

// A correction by someone who has just read the job.
const correct = (store: Store, changes: Changes) =>
	Effect.suspend(() =>
		updatePrintJob({ id: jobId, seenUpdatedAt: store.job.updatedAt, ...changes }),
	)

const grams = (...usages: ReadonlyArray<readonly [SpoolId, number]>) => ({
	filaments: usages.map(([spoolId, amount]) => ({ spoolId, grams: PositiveGrams.make(amount) })),
})

const using = <A, E, R>(store: Store, effect: Effect.Effect<A, E, R>) =>
	effect.pipe(Effect.provide(makeTestLive(store)))

describe("correcting grams", () => {
	it.effect("takes the difference off the spool and works the cost out again", () => {
		const store = makeStore()

		return using(
			store,
			Effect.gen(function* () {
				const before = yield* correct(store, { notes: Option.some("first") })
				const after = yield* correct(store, grams([whiteId, 41]))

				expect(left(store, whiteId)).toBe(497)
				expect([before.filamentCostYen, after.filamentCostYen]).toStrictEqual([76, 82])
				expect(Option.map(after.edit, (edit) => edit.spoolWeights)).toStrictEqual(
					Option.some([{ spoolId: whiteId, fromGrams: 500, toGrams: 497 }]),
				)
				expect(Option.map(after.edit, (edit) => edit.changes)).toStrictEqual(
					Option.some([
						{ field: "grams", spoolId: whiteId, from: Option.some(38), to: Option.some(41) },
					]),
				)
			}),
		)
	})

	it.effect("changes only the record when the spool weight is left alone", () => {
		const store = makeStore()

		return using(
			store,
			Effect.gen(function* () {
				const job = yield* correct(store, {
					...grams([whiteId, 41]),
					changeSpoolWeights: false,
				})

				expect(left(store, whiteId)).toBe(500)
				expect(job.filaments.map((usage) => usage.grams)).toStrictEqual([41])
				expect(job.filamentCostYen).toBe(82)
				expect(Option.map(job.edit, (edit) => edit.notices)).toStrictEqual(
					Option.some([{ _tag: "SpoolWeightsKept" }]),
				)

				// The choice is not remembered: the next correction moves the weight again.
				yield* correct(store, grams([whiteId, 40]))

				expect(left(store, whiteId)).toBe(501)
			}),
		)
	})

	it.effect("moves the weight by exact hundredths of a gram", () => {
		const store = makeStore({
			job: printed({ filaments: [used(whiteId, 0.1)] }),
			spools: [spool(whiteId, 0.3)],
		})

		return using(
			store,
			Effect.gen(function* () {
				yield* correct(store, grams([whiteId, 0.2]))

				expect(left(store, whiteId)).toBe(0.2)
			}),
		)
	})

	it.effect("never changes a spool's status", () => {
		const store = makeStore({
			spools: [spool(whiteId, 0, "empty"), spool(blackId, 200, "sealed")],
		})

		return using(
			store,
			Effect.gen(function* () {
				yield* correct(store, grams([whiteId, 30], [blackId, 5]))

				expect(
					Array.from(store.spools.values(), (s) => [s.remainingGrams, s.status]),
				).toStrictEqual([
					[8, "empty"],
					[195, "sealed"],
				])
			}),
		)
	})

	it.effect("stops a spool at 0 g, says so, and still saves the print", () => {
		const store = makeStore({ spools: [spool(whiteId, 2)] })

		return using(
			store,
			Effect.gen(function* () {
				const job = yield* correct(store, grams([whiteId, 41.5]))

				expect(left(store, whiteId)).toBe(0)
				expect(job.filaments.map((usage) => usage.grams)).toStrictEqual([41.5])
				expect(Option.map(job.edit, (edit) => edit.notices)).toStrictEqual(
					Option.some([{ _tag: "SpoolFloored", spoolId: whiteId, missingGrams: 1.5 }]),
				)
			}),
		)
	})

	it.effect("warns again for a spool that was already at 0 g", () => {
		const store = makeStore({ spools: [spool(whiteId, 0, "empty")] })

		return using(
			store,
			Effect.gen(function* () {
				const job = yield* correct(store, grams([whiteId, 39]))

				expect(left(store, whiteId)).toBe(0)
				expect(Option.map(job.edit, (edit) => [edit.spoolWeights, edit.notices])).toStrictEqual(
					Option.some([[], [{ _tag: "SpoolFloored", spoolId: whiteId, missingGrams: 1 }]]),
				)
			}),
		)
	})

	it.effect("gives a removed spool its grams back and takes them from the added one", () => {
		const store = makeStore()

		return using(
			store,
			Effect.gen(function* () {
				const job = yield* correct(store, grams([blackId, 40]))

				expect([left(store, whiteId), left(store, blackId)]).toStrictEqual([538, 160])
				expect(job.filaments.map((usage) => usage.spoolId)).toStrictEqual([blackId])
				expect(Option.map(job.edit, (edit) => edit.changes)).toStrictEqual(
					Option.some([
						{ field: "grams", spoolId: whiteId, from: Option.some(38), to: Option.none() },
						{ field: "grams", spoolId: blackId, from: Option.none(), to: Option.some(40) },
					]),
				)
			}),
		)
	})

	it.effect("never gives a spool back past its full weight", () => {
		const store = makeStore({ spools: [spool(whiteId, 990)] })

		return using(
			store,
			Effect.gen(function* () {
				const job = yield* correct(store, grams())

				expect(left(store, whiteId)).toBe(1000)
				expect(job.filaments).toStrictEqual([])
				expect(job.filamentCostYen).toBe(0)
				expect(Option.map(job.edit, (edit) => edit.notices)).toStrictEqual(
					Option.some([{ _tag: "SpoolCappedAtFull", spoolId: whiteId, droppedGrams: 28 }]),
				)
			}),
		)
	})

	it.effect("leaves a spool recorded above full where it is when grams come back", () => {
		const store = makeStore({ spools: [spool(whiteId, 1010)] })

		return using(
			store,
			Effect.gen(function* () {
				yield* correct(store, grams([whiteId, 30]))

				expect(left(store, whiteId)).toBe(1010)
			}),
		)
	})

	it.effect("changes the record alone for a spool that has been deleted", () => {
		const store = makeStore({
			job: printed({ filaments: [used(goneId, 10), used(whiteId, 38)] }),
		})

		return using(
			store,
			Effect.gen(function* () {
				const job = yield* correct(store, grams([goneId, 12], [whiteId, 39]))

				expect(job.filaments.map((usage) => usage.grams)).toStrictEqual([12, 39])
				expect(left(store, whiteId)).toBe(499)
				expect(Option.map(job.edit, (edit) => edit.notices)).toStrictEqual(
					Option.some([{ _tag: "SpoolDeleted", spoolId: goneId }]),
				)
			}),
		)
	})

	it.effect("refuses an added spool nothing has, and writes nothing", () => {
		const store = makeStore()

		return using(
			store,
			Effect.gen(function* () {
				const error = yield* Effect.flip(correct(store, grams([whiteId, 41], [goneId, 5])))

				expect(error).toMatchObject({ _tag: "SpoolNotFound", id: goneId })
				expect([store.writes, store.edits.length, left(store, whiteId)]).toStrictEqual([0, 0, 500])
			}),
		)
	})

	it.effect("locks the queue, then the job, then every spool in id order", () => {
		const store = makeStore({ job: printed({ filaments: [used(blackId, 3)] }) })

		return using(
			store,
			Effect.gen(function* () {
				yield* correct(store, grams([whiteId, 4], [blackId, 3]))

				expect(store.locks).toStrictEqual(["queue", "job", whiteId, blackId])
			}),
		)
	})
})

describe("saying that the queue was left alone", () => {
	const otherJobId = PrintJobId.make(uuid(2))
	const failedRun = (fields: Partial<PrintJobRecord> = {}) =>
		unsuccessful("failed", { plate: Option.some("clips"), createdAt: recordedAt, ...fields })
	const successfulRun = printed({
		plate: Option.some("clips"),
		plateId: Option.some(plateId),
		createdAt: recordedAt,
	})

	const queueNotices = (setup: Setup, outcome: PrintOutcome) => {
		const store = makeStore({ plates: [clipPlate], ...setup })

		return using(
			store,
			correct(store, { outcome }).pipe(
				Effect.map((job) =>
					Option.match(job.edit, { onNone: () => [], onSome: (edit) => edit.notices }),
				),
			),
		)
	}

	it.effect("stays silent for a plate that was never queued", () =>
		Effect.gen(function* () {
			expect(yield* queueNotices({ job: failedRun() }, "success")).toStrictEqual([])
			expect(yield* queueNotices({ job: successfulRun }, "failed")).toStrictEqual([])
		}),
	)

	it.effect("stays silent for a failed print whose name no plate has", () =>
		Effect.gen(function* () {
			const job = failedRun({ plate: Option.some("from the printer") })

			expect(yield* queueNotices({ job, runs: [waiting] }, "cancelled")).toStrictEqual([])
		}),
	)

	it.effect("stays silent for a failed print when its plate was queued after it", () =>
		Effect.gen(function* () {
			const runs = [{ ...waiting, createdAt: after }]

			expect(yield* queueNotices({ job: failedRun(), runs }, "success")).toStrictEqual([])
		}),
	)

	it.effect("stays silent for a failed print when an earlier print finished the entry", () =>
		Effect.gen(function* () {
			const runs = [finishedBy(otherJobId, before)]

			expect(yield* queueNotices({ job: failedRun(), runs }, "success")).toStrictEqual([])
		}),
	)

	it.effect("speaks for a failed print when a later print finished the entry", () =>
		Effect.gen(function* () {
			const runs = [finishedBy(otherJobId, after)]

			expect(yield* queueNotices({ job: failedRun(), runs }, "success")).toStrictEqual([
				{ _tag: "QueueUnchanged" },
			])
		}),
	)

	it.effect("stays silent for a successful print that finished no entry", () =>
		Effect.gen(function* () {
			const runs = [waiting, finishedBy(otherJobId, after)]

			expect(yield* queueNotices({ job: successfulRun, runs }, "failed")).toStrictEqual([])
		}),
	)
})

describe("correcting the result", () => {
	it.effect("adds the plate's items to stock when a failed print turns out fine", () => {
		const store = makeStore({
			job: unsuccessful("failed", { plate: Option.some("clips"), createdAt: recordedAt }),
			plates: [clipPlate],
			runs: [waiting],
		})

		return using(
			store,
			Effect.gen(function* () {
				const job = yield* correct(store, { outcome: "success" })

				expect(inStock(store)).toStrictEqual([4, 0])
				expect(job.plateId).toStrictEqual(Option.some(plateId))
				expect(job.outputs).toStrictEqual([clip(4)])
				expect(left(store, whiteId)).toBe(500)
				expect(Option.map(job.edit, (edit) => [edit.stock, edit.notices])).toStrictEqual(
					Option.some([[{ productSku: "CLIP", quantity: 4 }], [{ _tag: "QueueUnchanged" }]]),
				)
				expect(store.movements.map((stored) => stored.notes)).toStrictEqual([
					Option.some("The job's result changed from failed to success."),
				])
			}),
		)
	})

	it.effect("adds nothing and says so when no finished items are known", () => {
		const store = makeStore({ job: unsuccessful("cancelled") })

		return using(
			store,
			Effect.gen(function* () {
				const job = yield* correct(store, { outcome: "success" })

				expect(job.outcome).toBe("success")
				expect(store.movements).toStrictEqual([])
				expect(Option.map(job.edit, (edit) => edit.notices)).toStrictEqual(
					Option.some([{ _tag: "ItemsUnknown" }]),
				)
			}),
		)
	})

	it.effect(
		"takes the items out again when a print turns out failed, and keeps its filament",
		() => {
			const store = makeStore()

			return using(
				store,
				Effect.gen(function* () {
					const job = yield* correct(store, {
						outcome: "failed",
						failureReason: Option.some("Warped."),
					})

					expect(inStock(store)).toStrictEqual([0, 0])
					expect(job.outputs).toStrictEqual([])
					expect(job.failureReason).toStrictEqual(Option.some("Warped."))
					expect(left(store, whiteId)).toBe(500)
					expect(job.filamentCostYen).toBe(76)
					expect(Option.map(job.edit, (edit) => [edit.stock, edit.notices])).toStrictEqual(
						Option.some([
							[
								{ productSku: "CLIP", quantity: -4 },
								{ productSku: "HOOK", quantity: -1 },
							],
							// A print that names no plate never advanced a queue entry.
							[],
						]),
					)
				}),
			)
		},
	)

	it.effect("ends where it started when the result is changed back and forth", () => {
		const store = makeStore()

		return using(
			store,
			Effect.gen(function* () {
				const steps = yield* Effect.forEach(
					["failed", "success", "cancelled", "failed", "success"] as const,
					(outcome) => correct(store, { outcome }).pipe(Effect.map(() => inStock(store))),
				)

				expect(steps).toStrictEqual([
					[0, 0],
					[4, 1],
					[0, 0],
					[0, 0],
					[4, 1],
				])
				expect(store.job.outputs).toStrictEqual([clip(4), hook(1)])
				expect(store.edits).toHaveLength(5)
				expect(left(store, whiteId)).toBe(500)
			}),
		)
	})

	it.effect("brings back an empty list of items rather than reading the plate again", () => {
		const store = makeStore({
			job: printed({ plate: Option.some("clips"), outputs: [] }),
			plates: [clipPlate],
		})

		return using(
			store,
			Effect.gen(function* () {
				yield* correct(store, { outcome: "failed" })
				yield* correct(store, { outcome: "success" })

				expect(store.job.outputs).toStrictEqual([])
				expect(store.movements).toStrictEqual([])
			}),
		)
	})

	it.effect("keeps the items of a print that is not for stock out of stock", () => {
		const store = makeStore({ job: printed({ purpose: "personal" }) })

		return using(
			store,
			Effect.gen(function* () {
				yield* correct(store, { outcome: "failed" })
				const job = yield* correct(store, { outcome: "success" })

				expect(job.outputs).toStrictEqual([clip(4), hook(1)])
				expect(store.movements).toStrictEqual([])
			}),
		)
	})

	it.effect(
		"refuses to remove items that are already gone, with the count, and writes nothing",
		() => {
			const job = printed()
			const store = makeStore({
				job,
				movements: [...recordedMovements(job), sold(clipId, 3, 10), sold(hookId, 1, 11)],
			})

			return using(
				store,
				Effect.gen(function* () {
					const refused = {
						_tag: "StockAlreadyGone",
						shortages: [
							{ productSku: "CLIP", missing: 3 },
							{ productSku: "HOOK", missing: 1 },
						],
					}
					const byResult = yield* Effect.flip(
						correct(store, { outcome: "failed", ...grams([whiteId, 50]) }),
					)
					const byPurpose = yield* Effect.flip(correct(store, { purpose: "personal" }))

					expect(byResult).toMatchObject(refused)
					expect(byPurpose).toMatchObject(refused)
					expect([store.writes, store.edits.length, store.movements.length]).toStrictEqual([
						0, 0, 4,
					])
					expect(left(store, whiteId)).toBe(500)
				}),
			)
		},
	)

	it.effect("removes the items when other stock covers what was sold", () => {
		const job = printed()
		const found = new StockMovement({ ...sold(clipId, -3, 12), reason: "adjust" })
		const store = makeStore({
			job,
			movements: [...recordedMovements(job), found, sold(clipId, 3, 10)],
		})

		return using(
			store,
			Effect.gen(function* () {
				yield* correct(store, { outcome: "failed" })

				expect(inStock(store)).toStrictEqual([0, 0])
			}),
		)
	})

	it.effect("leaves the queue alone and says so for a print that finished an entry", () => {
		const store = makeStore({
			job: printed({ plate: Option.some("clips"), plateId: Option.some(plateId) }),
			runs: [finishedBy(jobId, recordedAt)],
		})

		return using(
			store,
			Effect.gen(function* () {
				// The queue stub dies on every write, so reaching the end proves the queue was not written.
				const job = yield* correct(store, { outcome: "failed" })

				expect(job.plateId).toStrictEqual(Option.some(plateId))
				expect(Option.map(job.edit, (edit) => edit.notices)).toStrictEqual(
					Option.some([{ _tag: "QueueUnchanged" }]),
				)
			}),
		)
	})
})

const platePart = (suffix: number, name: string) =>
	new PlateRecord({
		...clipPlate,
		id: PlateId.make(uuid(suffix)),
		name,
		outputs: [{ ...hook(1), way: 1 }],
	})

// A hook is made from a body and a lid, each printed on its own plate.
const bodyPlate = platePart(32, "body")
const lidPlate = platePart(33, "lid")

describe("changing the result of a run of a product made from several plates", () => {
	const refused = (store: Store, outcome: PrintOutcome) =>
		Effect.gen(function* () {
			const before = [store.writes, store.edits.length, store.movements.length]
			const error = yield* Effect.flip(
				correct(store, { outcome, ...grams([whiteId, 50]), notes: Option.some("kept out") }),
			)

			expect(error).toMatchObject({ _tag: "SetResultLocked", productSkus: ["HOOK"] })
			expect(error.message).toBe(
				"Nothing was saved, because spooled cannot change whether a print succeeded when it belongs to a product made from several plates: HOOK.",
			)
			expect([store.writes, store.edits.length, store.movements.length]).toStrictEqual(before)
			expect(left(store, whiteId)).toBe(500)
		})

	const run = (plate: PlateRecord, fields: Partial<PrintJobRecord>) =>
		printed({ plate: Option.some(plate.name), plateId: Option.some(plate.id), ...fields })

	it.effect("lets a run that completed nothing change its result, and moves no items", () => {
		const store = makeStore({
			job: run(bodyPlate, { outputs: [] }),
			plates: [bodyPlate, lidPlate],
		})

		return using(
			store,
			Effect.gen(function* () {
				const job = yield* correct(store, { outcome: "failed" })

				expect(job.outcome).toBe("failed")
				expect(inStock(store)).toStrictEqual([0, 0])
				expect(job.edit.pipe(Option.map((edit) => edit.notices))).toStrictEqual(Option.some([]))
			}),
		)
	})

	it.effect("refuses it for a run recorded before its product gained a plate", () => {
		const joined = new PlateRecord({ ...lidPlate, createdAt: new Date(5000) })
		const store = makeStore({
			job: run(bodyPlate, { outputs: [] }),
			plates: [bodyPlate, joined],
		})

		return using(store, refused(store, "failed"))
	})

	it.effect("refuses it for recorded items of such a product on a run that names no plate", () => {
		const store = makeStore({
			job: printed({ outputs: [hook(1)] }),
			plates: [bodyPlate, lidPlate],
		})

		return using(store, refused(store, "failed"))
	})

	it.effect("refuses to bring back items of a product that has since gained a plate", () => {
		const store = makeStore({ job: printed({ outputs: [hook(1)] }), plates: [bodyPlate] })

		return using(
			store,
			Effect.gen(function* () {
				yield* correct(store, { outcome: "failed" })

				store.plates.push(lidPlate)

				const error = yield* Effect.flip(correct(store, { outcome: "success" }))

				expect(error).toMatchObject({ _tag: "SetResultLocked", productSkus: ["HOOK"] })
				expect(inStock(store)).toStrictEqual([0, 0])
			}),
		)
	})

	it.effect("still corrects everything else, and changes failed to cancelled", () => {
		const store = makeStore({
			job: unsuccessful("failed", { plate: Option.some("body") }),
			plates: [bodyPlate, lidPlate],
		})

		return using(
			store,
			Effect.gen(function* () {
				const job = yield* correct(store, { outcome: "cancelled", ...grams([whiteId, 50]) })

				expect(job.outcome).toBe("cancelled")
				expect(left(store, whiteId)).toBe(488)
				expect(store.movements).toStrictEqual([])
			}),
		)
	})
})

const Hundredths = Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 150_000 }))

// One save of the grams of both spools. Zero leaves the spool off the print.
const GramsEdit = Schema.Struct({ white: Hundredths, black: Hundredths, weights: Schema.Boolean })

const Chain = Schema.Array(GramsEdit).check(Schema.isMaxLength(6))

const saveGrams = (store: Store, edit: typeof GramsEdit.Type) => {
	const usages = [
		[whiteId, edit.white / 100],
		[blackId, edit.black / 100],
	] as const

	return correct(store, {
		...grams(...usages.filter(([, amount]) => amount > 0)),
		changeSpoolWeights: edit.weights,
	})
}

const gramsOnPrint = (store: Store, id: SpoolId) =>
	Math.round((store.job.filaments.find((usage) => usage.spoolId === id)?.grams ?? 0) * 100)

const bothSpools = (store: Store) => [left(store, whiteId), left(store, blackId)]

// The white spool starts anywhere, above its full weight included, with a print of 38 g recorded on it.
const startingAt = (weight: number) =>
	makeStore({ spools: [spool(whiteId, weight / 100), spool(blackId, 200)] })

describe("the grams a print really took from a spool", () => {
	const roundTrip = (weight: number, recorded: number, edited: number) => {
		const store = makeStore({
			job: printed({ filaments: [used(whiteId, recorded)] }),
			spools: [spool(whiteId, weight)],
		})

		return using(
			store,
			Effect.forEach([edited, recorded], (amount) =>
				correct(store, grams(...(amount > 0 ? [[whiteId, amount] as const] : []))).pipe(
					Effect.map(() => left(store, whiteId)),
				),
			),
		)
	}

	it.effect("comes back from the floor to the weight it started at", () =>
		Effect.gen(function* () {
			expect(yield* roundTrip(5, 38, 50)).toStrictEqual([0, 5])
		}),
	)

	it.effect("comes back from a full spool to the weight it started at", () =>
		Effect.gen(function* () {
			expect(yield* roundTrip(990, 38, 10)).toStrictEqual([1000, 990])
			expect(yield* roundTrip(990, 38, 0)).toStrictEqual([1000, 990])
		}),
	)

	it.effect("comes back to a weight above full", () =>
		Effect.gen(function* () {
			expect(yield* roundTrip(1010, 38, 58)).toStrictEqual([990, 1010])
		}),
	)

	it.effect("counts grams saved with the switch off as already off the spool", () => {
		const store = makeStore()

		return using(
			store,
			Effect.gen(function* () {
				yield* correct(store, { ...grams([whiteId, 41]), changeSpoolWeights: false })
				yield* correct(store, grams([whiteId, 38]))

				expect(left(store, whiteId)).toBe(503)
			}),
		)
	})

	it.effect.prop(
		"lands where it started when any save in any chain is undone",
		{ weight: Hundredths, chain: Chain },
		({ weight, chain }) => {
			const store = startingAt(weight)

			return using(
				store,
				Effect.forEach(chain, (edit) =>
					Effect.gen(function* () {
						const weights = bothSpools(store)
						const back = {
							white: gramsOnPrint(store, whiteId),
							black: gramsOnPrint(store, blackId),
							weights: edit.weights,
						}

						yield* saveGrams(store, edit)
						yield* saveGrams(store, back)

						expect(bothSpools(store)).toStrictEqual(weights)

						yield* saveGrams(store, edit)

						for (const [index, current] of bothSpools(store).entries()) {
							expect(current).toBeGreaterThanOrEqual(0)
							expect(current).toBeLessThanOrEqual(index === 0 ? Math.max(1000, weight / 100) : 1000)
						}
					}),
				),
			)
		},
	)

	it.effect.prop(
		"leaves a spool at a weight that depends only on the grams now saved, with the switch on",
		{ weight: Hundredths, chain: Chain },
		({ weight, chain }) => {
			const store = startingAt(weight)
			const expected = (held: number, full: number, current: number) =>
				Math.min(full, Math.max(0, held - current)) / 100

			return using(
				store,
				Effect.forEach(chain, (edit) =>
					saveGrams(store, { ...edit, weights: true }).pipe(
						Effect.map(() =>
							expect(bothSpools(store)).toStrictEqual([
								expected(weight + 3800, Math.max(100_000, weight), edit.white),
								expected(20_000, 100_000, edit.black),
							]),
						),
					),
				),
			)
		},
	)
})

describe("correcting grams that were estimated", () => {
	const estimated = () =>
		makeStore({ job: printed({ gramsEstimate: Option.some<GramsEstimate>("plate") }) })

	for (const changeSpoolWeights of [true, false]) {
		it.effect(`stops calling them an estimate, switch ${changeSpoolWeights ? "on" : "off"}`, () => {
			const store = estimated()

			return using(
				store,
				Effect.gen(function* () {
					const corrected = yield* correct(store, {
						...grams([whiteId, 41]),
						changeSpoolWeights,
					})

					expect(corrected.gramsEstimate).toStrictEqual(Option.none())
					expect(Option.getOrThrow(corrected.edit).changes).toContainEqual({
						field: "gramsEstimate",
						from: Option.some("plate"),
						to: Option.none(),
					})
				}),
			)
		})
	}

	it.effect("keeps calling them an estimate when no grams change", () => {
		const store = estimated()

		return using(
			store,
			Effect.gen(function* () {
				const corrected = yield* correct(store, {
					...grams([whiteId, 38]),
					notes: Option.some("Weighed nothing."),
				})

				expect(corrected.gramsEstimate).toStrictEqual(Option.some("plate"))
			}),
		)
	})
})

describe("a weighing between corrections", () => {
	const charged = (takenGrams: number, ceilingGrams = 1000) => ({
		spoolId: whiteId,
		takenGrams,
		ceilingGrams: Grams.make(ceilingGrams),
	})
	const weigh = (remainingGrams: number) =>
		adjustSpool({ id: whiteId, remainingGrams: Grams.make(remainingGrams) })
	// A print of 38 g on a spool that had 10 g, which left the spool at 0 g.
	const floored = () => {
		const store = makeStore({ spools: [spool(whiteId, 0), spool(blackId, 200)] })

		store.charges.set(whiteId, charged(10))

		return store
	}

	for (const [edited, expected] of [
		[39, 499],
		[37, 501],
	] as const) {
		it.effect(`moves the measured weight by the difference from 38 g to ${edited} g`, () => {
			const store = floored()

			return using(
				store,
				Effect.gen(function* () {
					yield* weigh(500)
					yield* correct(store, grams([whiteId, edited]))

					expect(left(store, whiteId)).toBe(expected)
				}),
			)
		})
	}

	it.effect("forgets held back grams also when the next save keeps the weight", () => {
		const store = floored()

		return using(
			store,
			Effect.gen(function* () {
				yield* weigh(500)
				yield* correct(store, { ...grams([whiteId, 39]), changeSpoolWeights: false })
				yield* correct(store, grams([whiteId, 40]))

				expect(left(store, whiteId)).toBe(499)
			}),
		)
	})

	it.effect("forgets grams a full spool could not take back", () => {
		const store = makeStore()

		return using(
			store,
			Effect.gen(function* () {
				yield* weigh(990)
				yield* correct(store, grams([whiteId, 10]))

				expect(left(store, whiteId)).toBe(1000)

				yield* weigh(800)
				yield* correct(store, grams([whiteId, 11]))

				expect(left(store, whiteId)).toBe(799)
			}),
		)
	})

	it.effect("also settles a spool that has since left the print", () => {
		const store = makeStore()

		return using(
			store,
			Effect.gen(function* () {
				yield* weigh(990)
				yield* correct(store, grams([blackId, 38]))
				yield* weigh(800)
				yield* correct(store, grams([whiteId, 38]))

				expect(left(store, whiteId)).toBe(762)
			}),
		)
	})

	it.effect("forgets a weight above full that was found before the weighing", () => {
		const store = makeStore()

		store.charges.set(whiteId, charged(38, 1010))

		return using(
			store,
			Effect.gen(function* () {
				yield* weigh(990)
				yield* correct(store, grams([whiteId, 10]))

				expect(left(store, whiteId)).toBe(1000)
			}),
		)
	})

	it.effect("keeps what a print took when only the status or the notes change", () => {
		const store = floored()

		return using(
			store,
			Effect.gen(function* () {
				yield* adjustSpool({ id: whiteId, status: "empty", notes: Option.some("Ran out.") })

				expect(store.charges.get(whiteId)).toStrictEqual(charged(10))
			}),
		)
	})
})

describe("correcting the purpose", () => {
	it.effect("keeps the job's stock at its items when stock and at zero otherwise", () => {
		const store = makeStore()

		return using(
			store,
			Effect.gen(function* () {
				const steps = yield* Effect.forEach(
					["personal", "personal", "gift", "stock", "stock", "test", "stock"] as const,
					(purpose) =>
						correct(store, { purpose }).pipe(Effect.map((job) => [job.purpose, ...inStock(store)])),
				)

				expect(steps).toStrictEqual([
					["personal", 0, 0],
					["personal", 0, 0],
					["gift", 0, 0],
					["stock", 4, 1],
					["stock", 4, 1],
					["test", 0, 0],
					["stock", 4, 1],
				])
				// Two movements at the start and two for each change that crosses between stock and the rest.
				expect(store.movements).toHaveLength(10)
			}),
		)
	})

	// A job recorded before only stock prints counted keeps its movements until its result or purpose changes.
	it.effect("leaves old movements alone until the purpose changes, then removes them", () => {
		const store = makeStore({
			job: printed({ purpose: "personal" }),
			movements: [movement(clipId, 4, 1), movement(hookId, 1, 2)],
		})

		return using(
			store,
			Effect.gen(function* () {
				yield* correct(store, { notes: Option.some("kept") })

				expect(inStock(store)).toStrictEqual([4, 1])

				yield* correct(store, { purpose: "gift" })

				expect(inStock(store)).toStrictEqual([0, 0])
			}),
		)
	})
})

describe("correcting the other details", () => {
	it.effect("sets, keeps and clears the nozzles and build plate, and moves no stock", () => {
		const store = makeStore()
		const setup = () => [store.job.leftNozzleId, store.job.rightNozzleId, store.job.bedId]

		return using(
			store,
			Effect.gen(function* () {
				yield* correct(store, {
					leftNozzleKey: Option.some(direct.key),
					rightNozzleKey: Option.some(bowden.key),
					bedKey: Option.some(textured.key),
				})

				expect(setup()).toStrictEqual([
					Option.some(direct.id),
					Option.some(bowden.id),
					Option.some(textured.id),
				])

				const cleared = yield* correct(store, { rightNozzleKey: Option.none() })

				expect(setup()).toStrictEqual([
					Option.some(direct.id),
					Option.none(),
					Option.some(textured.id),
				])
				expect(Option.map(cleared.edit, (edit) => edit.changes)).toStrictEqual(
					Option.some([{ field: "rightNozzle", from: Option.some(bowden.key), to: Option.none() }]),
				)
				expect(store.movements).toHaveLength(2)
			}),
		)
	})

	it.effect("refuses a nozzle that does not fit the side and a key nothing has", () => {
		const store = makeStore()

		return using(
			store,
			Effect.gen(function* () {
				const wrongSide = yield* Effect.flip(
					correct(store, { leftNozzleKey: Option.some(bowden.key) }),
				)
				const noNozzle = yield* Effect.flip(
					correct(store, { leftNozzleKey: Option.some(NozzleKey.make("none")) }),
				)
				const noBed = yield* Effect.flip(
					correct(store, { bedKey: Option.some(BedKey.make("none")) }),
				)

				expect([wrongSide._tag, noNozzle._tag, noBed._tag]).toStrictEqual([
					"NozzleDoesNotFit",
					"NozzleNotFound",
					"BedNotFound",
				])
			}),
		)
	})

	it.effect("changes the times and minutes, and works electricity out again", () => {
		const store = makeStore()
		const startedAt = new Date("2026-12-01T09:00:00Z")

		return using(
			store,
			Effect.gen(function* () {
				const job = yield* correct(store, {
					startedAt,
					finishedAt: Option.none(),
					minutes: Option.none(),
				})

				expect([job.startedAt, job.finishedAt, job.minutes]).toStrictEqual([
					startedAt,
					Option.none(),
					Option.none(),
				])
				expect(job.electricityCostYen).toStrictEqual(Option.none())
				expect(Option.map(job.edit, (edit) => edit.changes.map((c) => c.field))).toStrictEqual(
					Option.some(["startedAt", "finishedAt", "minutes"]),
				)
			}),
		)
	})

	it.effect("refuses an end before the start, and allows an end at the start", () => {
		const store = makeStore()

		return using(
			store,
			Effect.gen(function* () {
				const early = yield* Effect.flip(
					correct(store, { finishedAt: Option.some(new Date("2026-12-01T09:59:00Z")) }),
				)
				const late = yield* Effect.flip(
					correct(store, { startedAt: new Date("2026-12-01T12:01:00Z") }),
				)

				expect([early._tag, late._tag]).toStrictEqual([
					"PrintEndsBeforeStart",
					"PrintEndsBeforeStart",
				])
				expect(store.writes).toBe(0)

				yield* correct(store, { finishedAt: Option.some(store.job.startedAt) })

				expect(store.writes).toBe(1)
			}),
		)
	})

	it.effect("corrects another field of a print whose stored times are the wrong way round", () => {
		const store = makeStore({
			job: printed({ finishedAt: Option.some(new Date("2026-12-01T09:00:00Z")) }),
		})

		return using(
			store,
			Effect.gen(function* () {
				const job = yield* correct(store, { notes: Option.some("clock was off") })

				expect(job.notes).toStrictEqual(Option.some("clock was off"))
			}),
		)
	})

	it.effect("clears the needs-review mark and keeps the review note", () => {
		const store = makeStore({
			job: printed({ needsReview: true, reviewNote: Option.some("Spool unknown.") }),
		})

		return using(
			store,
			Effect.gen(function* () {
				const job = yield* correct(store, { needsReview: false })

				expect([job.needsReview, job.reviewNote]).toStrictEqual([
					false,
					Option.some("Spool unknown."),
				])
			}),
		)
	})

	it.effect("writes nothing at all when everything sent is already so", () => {
		const store = makeStore()

		return using(
			store,
			Effect.gen(function* () {
				const job = yield* correct(store, {
					outcome: "success",
					purpose: "stock",
					startedAt: new Date("2026-12-01T10:00:00Z"),
					finishedAt: Option.some(new Date("2026-12-01T12:00:00Z")),
					minutes: Option.some(120),
					notes: Option.none(),
					needsReview: false,
					...grams([whiteId, 38]),
				})

				expect(job.edit).toStrictEqual(Option.none())
				expect([store.writes, store.edits.length, store.movements.length]).toStrictEqual([0, 0, 2])
				expect(job.updatedAt).toStrictEqual(new Date(0))
			}),
		)
	})

	it.effect("fails for an id no job has", () => {
		const store = makeStore()

		return using(
			store,
			Effect.gen(function* () {
				const error = yield* Effect.flip(
					updatePrintJob({
						id: PrintJobId.make(uuid(99)),
						seenUpdatedAt: new Date(0),
						purpose: "personal",
					}),
				)

				expect(error._tag).toBe("PrintJobNotFound")
				expect(store.movements).toHaveLength(2)
			}),
		)
	})
})

describe("history and stale corrections", () => {
	it.effect("records who changed what, and when", () => {
		const store = makeStore()

		return using(
			store,
			Effect.gen(function* () {
				yield* correct(store, { notes: Option.some("first") })
				yield* correct(store, { notes: Option.some("second") }).pipe(
					Effect.provideService(CurrentActor, { name: "moss" }),
				)

				expect(store.edits.map((edit) => [edit.actor, edit.changes])).toStrictEqual([
					["local", [{ field: "notes", from: Option.none(), to: Option.some("first") }]],
					["moss", [{ field: "notes", from: Option.some("first"), to: Option.some("second") }]],
				])
				expect(store.edits.every((edit) => edit.printJobId === jobId)).toBe(true)
			}),
		)
	})

	it.effect("refuses the second of two saves made from the same reading", () => {
		const store = makeStore()
		const seenUpdatedAt = store.job.updatedAt
		const save = (amount: number) =>
			updatePrintJob({ id: jobId, seenUpdatedAt, ...grams([whiteId, amount]) })

		return using(
			store,
			Effect.gen(function* () {
				yield* save(41)

				const second = yield* Effect.flip(save(50))

				expect(second).toMatchObject({ _tag: "PrintJobChanged", id: jobId })
				expect(left(store, whiteId)).toBe(497)
				expect(store.edits).toHaveLength(1)
			}),
		)
	})
})

describe("what each caller may send", () => {
	const sent = {
		id: jobId,
		seenUpdatedAt: "2026-12-01T12:00:00.000Z",
		notes: "Brim lifted.",
		failureReason: null,
		outcome: "failed",
		startedAt: "2026-12-01T09:00:00Z",
		finishedAt: null,
		minutes: 3,
		filaments: [{ spoolId: whiteId, grams: 1 }],
		changeSpoolWeights: false,
		needsReview: false,
	}

	it.effect("drops what an assistant may not change", () =>
		Effect.gen(function* () {
			const input = yield* Schema.decodeUnknownEffect(AssistantUpdatePrintJobInput)(sent)

			expect(Object.keys(input).toSorted()).toStrictEqual([
				"failureReason",
				"id",
				"notes",
				"seenUpdatedAt",
			])
			expect([input.notes, input.failureReason]).toStrictEqual([
				Option.some("Brim lifted."),
				Option.none(),
			])
		}),
	)

	it.effect("accepts every field from the owner's app", () =>
		Effect.gen(function* () {
			const input = yield* Schema.decodeUnknownEffect(UpdatePrintJobInput)(sent)

			expect(Object.keys(input).toSorted()).toStrictEqual(Object.keys(sent).toSorted())
		}),
	)

	it.effect("rejects a spool listed twice, zero grams and marking a print for review", () =>
		Effect.gen(function* () {
			const decode = Schema.decodeUnknownEffect(UpdatePrintJobInput)
			const seen = { id: jobId, seenUpdatedAt: sent.seenUpdatedAt }
			const rejected = yield* Effect.forEach(
				[
					{
						...seen,
						filaments: [
							{ spoolId: whiteId, grams: 1 },
							{ spoolId: whiteId, grams: 2 },
						],
					},
					{ ...seen, filaments: [{ spoolId: whiteId, grams: 0 }] },
					{ ...seen, needsReview: true },
					{ id: jobId, notes: "no reading" },
				],
				(input) => Effect.flip(decode(input)),
			)

			expect(rejected).toHaveLength(4)
		}),
	)
})
