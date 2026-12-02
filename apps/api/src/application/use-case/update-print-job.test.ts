import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer, Option } from "effect"
import { PrintJobRecord, type PrintPurpose } from "../../domain/models/print-job"
import { PrintJobId } from "../../domain/models/print-job-id"
import { ProductId } from "../../domain/models/product"
import { StockMovement, StockMovementId } from "../../domain/models/stock"
import { BedKey, NozzleKey, Sku } from "../../domain/models/values"
import { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import { QueueRepository } from "../../domain/repositories/queue-repository"
import { SettingRepository } from "../../domain/repositories/setting-repository"
import { StockRepository } from "../../domain/repositories/stock-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { IdGenerator } from "../../domain/services/id-generator"
import { bed, makeFittedLive, makeFittedStore, nozzle } from "./in-memory-fitted"
import { updatePrintJob } from "./update-print-job"

const jobId = PrintJobId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10")
const clipId = ProductId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b11")
const hookId = ProductId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b12")

const outputs = [
	{ productId: clipId, productSku: Sku.make("CLIP"), quantity: 4 },
	{ productId: hookId, productSku: Sku.make("HOOK"), quantity: 1 },
]

const printed = (purpose: PrintPurpose) =>
	new PrintJobRecord({
		id: jobId,
		startedAt: new Date(0),
		finishedAt: Option.none(),
		minutes: Option.none(),
		plate: Option.none(),
		designId: Option.none(),
		designSlug: Option.none(),
		outcome: "success",
		purpose,
		failureReason: Option.none(),
		notes: Option.none(),
		source: "manual",
		printerJobId: Option.none(),
		needsReview: false,
		reviewNote: Option.none(),
		gramsEstimate: Option.none(),
		plateId: Option.none(),
		filaments: [],
		outputs,
		plateOutputs: [],
		leftNozzleId: Option.none(),
		rightNozzleId: Option.none(),
		bedId: Option.none(),
		leftNozzleKey: Option.none(),
		rightNozzleKey: Option.none(),
		bedKey: Option.none(),
		createdAt: new Date(0),
		updatedAt: new Date(0),
	})

const movement = (productId: ProductId, quantity: number, index: number) =>
	new StockMovement({
		id: StockMovementId.make(`01902d4e-7a1c-7c3f-bf2a-0000000001${index}0`),
		productId,
		productSku: Sku.make("CLIP"),
		quantity,
		reason: "printed",
		printJobId: Option.some(jobId),
		orderId: Option.none(),
		at: new Date(0),
		notes: Option.none(),
		createdAt: new Date(0),
		updatedAt: new Date(0),
	})

const direct = nozzle(901, "direct-04", { fits: "left" })
const bowden = nozzle(902, "bowden-06", { diameterMm: 0.6, fits: "right" })
const textured = bed(903, "textured")

const unused = () => Effect.die("not used")

const makeStore = (purpose: PrintPurpose, movements: ReadonlyArray<StockMovement>) => ({
	job: printed(purpose),
	movements: [...movements],
})

const inStock = (store: ReturnType<typeof makeStore>) =>
	[clipId, hookId].map((productId) =>
		store.movements
			.filter((stored) => stored.productId === productId)
			.reduce((sum, stored) => sum + stored.quantity, 0),
	)

const makeTestLive = (store: ReturnType<typeof makeStore>) => {
	let nextId = 0

	return Layer.mergeAll(
		makeFittedLive(makeFittedStore([direct, bowden], [textured])),
		Layer.succeed(IdGenerator, {
			nextId: () => Effect.sync(() => `01902d4e-7a1c-7c3f-bf2a-00000000000${++nextId}`),
		}),
		Layer.succeed(Transactor, { run: (effect) => effect }),
		Layer.succeed(SettingRepository, { findStored: () => Effect.succeed({}), save: unused }),
		Layer.succeed(QueueRepository, {
			lock: () => Effect.void,
			findActive: unused,
			findById: unused,
			insert: unused,
			update: unused,
		}),
		Layer.succeed(PrintJobRepository, {
			countPlateRuns: unused,
			findAll: unused,
			findById: (id) =>
				Effect.sync(() => Option.liftPredicate(store.job, (stored) => stored.id === id)),
			findForUpdate: (id) =>
				Effect.sync(() => Option.liftPredicate(store.job, (stored) => stored.id === id)),
			findByPrinterJobId: unused,
			insert: unused,
			update: (_id, patch) =>
				Effect.sync(() => {
					store.job = new PrintJobRecord({ ...store.job, ...patch })
				}),
		}),
		Layer.succeed(StockRepository, {
			findStock: unused,
			findMovements: () => Effect.sync(() => store.movements),
			insert: (added) =>
				Effect.sync(() => {
					store.movements.push(
						...added.map(
							(stored) =>
								new StockMovement({
									...stored,
									productSku: Sku.make("CLIP"),
									createdAt: new Date(0),
									updatedAt: new Date(0),
								}),
						),
					)
				}),
		}),
	)
}

describe("updatePrintJob", () => {
	it.effect("keeps the job's stock at its outputs when stock and at zero otherwise", () => {
		const store = makeStore("stock", [movement(clipId, 4, 1), movement(hookId, 1, 2)])
		const change = (purpose: PrintPurpose) =>
			updatePrintJob({ id: jobId, purpose }).pipe(
				Effect.map((job) => [job.purpose, ...inStock(store)]),
			)

		return Effect.gen(function* () {
			const steps = yield* Effect.forEach(
				["personal", "personal", "gift", "stock", "stock", "test", "stock"] as const,
				change,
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
		}).pipe(Effect.provide(makeTestLive(store)))
	})

	// A job recorded before only stock prints counted keeps its movements until its purpose changes.
	it.effect("leaves old movements alone until the purpose changes, then removes them", () => {
		const store = makeStore("personal", [movement(clipId, 4, 1), movement(hookId, 1, 2)])

		return Effect.gen(function* () {
			yield* updatePrintJob({ id: jobId, purpose: "personal" })

			expect(inStock(store)).toStrictEqual([4, 1])

			yield* updatePrintJob({ id: jobId, purpose: "gift" })

			expect(inStock(store)).toStrictEqual([0, 0])
		}).pipe(Effect.provide(makeTestLive(store)))
	})

	it.effect("sets, keeps and clears the nozzles and build plate, and moves no stock", () => {
		const store = makeStore("stock", [movement(clipId, 4, 1), movement(hookId, 1, 2)])
		const setup = () => [store.job.leftNozzleId, store.job.rightNozzleId, store.job.bedId]

		return Effect.gen(function* () {
			yield* updatePrintJob({
				id: jobId,
				leftNozzleKey: Option.some(direct.key),
				rightNozzleKey: Option.some(bowden.key),
				bedKey: Option.some(textured.key),
			})

			expect(setup()).toStrictEqual([
				Option.some(direct.id),
				Option.some(bowden.id),
				Option.some(textured.id),
			])

			yield* updatePrintJob({ id: jobId, rightNozzleKey: Option.none() })

			expect(setup()).toStrictEqual([
				Option.some(direct.id),
				Option.none(),
				Option.some(textured.id),
			])
			expect(store.job.purpose).toBe("stock")
			expect(store.movements).toHaveLength(2)
		}).pipe(Effect.provide(makeTestLive(store)))
	})

	it.effect("refuses a nozzle that does not fit the side and a key nothing has", () => {
		const store = makeStore("stock", [])

		return Effect.gen(function* () {
			const wrongSide = yield* Effect.flip(
				updatePrintJob({ id: jobId, leftNozzleKey: Option.some(bowden.key) }),
			)
			const noNozzle = yield* Effect.flip(
				updatePrintJob({ id: jobId, leftNozzleKey: Option.some(NozzleKey.make("none")) }),
			)
			const noBed = yield* Effect.flip(
				updatePrintJob({ id: jobId, bedKey: Option.some(BedKey.make("none")) }),
			)

			expect([wrongSide._tag, noNozzle._tag, noBed._tag]).toStrictEqual([
				"NozzleDoesNotFit",
				"NozzleNotFound",
				"BedNotFound",
			])
		}).pipe(Effect.provide(makeTestLive(store)))
	})

	it.effect("fails for an id no job has", () => {
		const store = makeStore("stock", [])

		return Effect.gen(function* () {
			const unknown = PrintJobId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b99")
			const error = yield* Effect.flip(updatePrintJob({ id: unknown, purpose: "personal" }))

			expect(error._tag).toBe("PrintJobNotFound")
			expect(store.movements).toStrictEqual([])
		}).pipe(Effect.provide(makeTestLive(store)))
	})
})
