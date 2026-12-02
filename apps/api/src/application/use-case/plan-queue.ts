import { Effect, Option, Schema } from "effect"
import { Quantity } from "../../domain/models/print-job"
import { CheckedQueueEntry, QueueEntryId } from "../../domain/models/queue-entry"
import { Sku } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import { OrderRepository } from "../../domain/repositories/order-repository"
import { PlateRepository } from "../../domain/repositories/plate-repository"
import type { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import { ProductRepository } from "../../domain/repositories/product-repository"
import { QueueRepository } from "../../domain/repositories/queue-repository"
import { StockRepository } from "../../domain/repositories/stock-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { checkEntries } from "../../domain/services/check-queue-entry"
import { IdGenerator } from "../../domain/services/id-generator"
import { planQueue as planRuns } from "../../domain/services/plan-queue"
import { waysOf } from "../../domain/services/plate-set"
import { readPlateRuns } from "./read-plate-runs"
import { readQueue } from "./read-queue"
import { readReadinessBooks } from "./read-readiness-books"
import type { ReadinessServices } from "./readiness-services"

export const PlanQueueResult = Schema.Struct({
	added: Schema.Array(CheckedQueueEntry),
	unplanned: Schema.Array(Schema.Struct({ productSku: Sku, short: Quantity })),
})
export type PlanQueueResult = typeof PlanQueueResult.Type

// Reads the books and works out the runs to add. Nothing is written.
export const readQueuePlan = Effect.gen(function* () {
	const products = yield* ProductRepository
	const stock = yield* StockRepository
	const plateRepository = yield* PlateRepository
	const orders = yield* OrderRepository

	const plates = yield* plateRepository.findAll({})
	const printable = new Set(
		plates.flatMap((plate) => plate.outputs.map((output) => output.productId)),
	)
	const runs = yield* Effect.forEach(printable, (productId) =>
		Effect.forEach(waysOf(plates, productId), (way) =>
			readPlateRuns(plates, productId, way, { forStock: true }),
		).pipe(
			// The plates of different ways are different plates, so their counts sit side by side in one map.
			Effect.map(
				(counted) => [productId, new Map(counted.flatMap((byPlate) => [...byPlate]))] as const,
			),
		),
	)
	const open = yield* orders.findAll({ status: "paid" })
	const plan = planRuns({
		products: yield* products.findAll({}),
		stock: yield* stock.findStock({}),
		plates,
		runs: new Map(runs),
		entries: yield* readQueue,
		orders: open,
	})

	return { plates, plan, orders: open }
})

// Runs inside one transaction under the queue lock, so two plans made at once cannot both queue the same shortage.
const addPlannedRuns = Effect.gen(function* () {
	const queue = yield* QueueRepository
	const ids = yield* IdGenerator

	yield* queue.lock()

	const { plates, plan } = yield* readQueuePlan

	const added = yield* Effect.forEach(plan.runs, ({ plate, orderId }) =>
		ids.nextId().pipe(
			Effect.map((id) => ({
				id: QueueEntryId.make(id),
				plateId: Option.some(plate.id),
				label: Option.none(),
				minutes: plate.minutes,
				purpose: "stock" as const,
				orderId,
				dueOn: Option.none(),
				priority: 0,
				status: "queued" as const,
				printAnyway: false,
				notes: Option.none(),
			})),
		),
	)

	yield* queue.insert(added)

	const addedIds = new Set(added.map((entry) => entry.id))

	const stored = (yield* readQueue).filter((entry) => addedIds.has(entry.id))

	return {
		added: checkEntries(stored, plates, yield* readReadinessBooks),
		unplanned: plan.unplanned,
	}
})

export const planQueue = (): Effect.Effect<
	PlanQueueResult,
	DbError,
	| QueueRepository
	| ProductRepository
	| StockRepository
	| PlateRepository
	| OrderRepository
	| PrintJobRepository
	| ReadinessServices
	| Transactor
	| IdGenerator
> =>
	Effect.gen(function* () {
		const transactor = yield* Transactor

		return yield* transactor.run(addPlannedRuns)
	}).pipe(Effect.withSpan("planQueue"))
