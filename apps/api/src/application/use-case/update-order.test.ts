import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer, Option, Schema } from "effect"
import { OrderId, OrderRecord, type OrderStatus, PlatformOrderId } from "../../domain/models/order"
import { PlatformId } from "../../domain/models/platform"
import { ProductId } from "../../domain/models/product"
import { StockMovement, StockMovementId } from "../../domain/models/stock"
import { Sku, Yen } from "../../domain/models/values"
import { OrderRepository } from "../../domain/repositories/order-repository"
import { PackagingRepository } from "../../domain/repositories/packaging-repository"
import { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import { ProductRepository } from "../../domain/repositories/product-repository"
import { SettingRepository } from "../../domain/repositories/setting-repository"
import { StockRepository } from "../../domain/repositories/stock-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { IdGenerator } from "../../domain/services/id-generator"
import { UpdateOrderInput, updateOrder } from "./update-order"

const orderId = OrderId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b80")

const movement = (fields: Pick<StockMovement, "id" | "quantity" | "reason" | "at">) =>
	new StockMovement({
		...fields,
		productId: ProductId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b81"),
		productSku: Sku.make("CABLE-CLIP-WHITE"),
		printJobId: Option.none(),
		orderId: Option.some(orderId),
		notes: Option.none(),
		createdAt: new Date(0),
		updatedAt: new Date(0),
	})

const unused = () => Effect.die("not used")

// Sets each status in turn on an order of 3 items, and returns the quantities its movements hold afterwards.
const movementsAfter = (initial: OrderStatus, statuses: ReadonlyArray<OrderStatus>) => {
	let stored = new OrderRecord({
		id: orderId,
		platformId: PlatformId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b82"),
		platformKey: "minne",
		platformOrderId: PlatformOrderId.make("M-1001"),
		orderedAt: new Date(0),
		status: initial,
		itemsTotalYen: Yen.make(1500),
		shippingChargedYen: Yen.make(210),
		feeYen: Yen.make(182),
		feeSource: "rule",
		notes: Option.none(),
		items: [],
		shipments: [],
		shipBy: Option.none(),
		createdAt: new Date(0),
		updatedAt: new Date(0),
	})
	const movements = [
		movement({
			id: StockMovementId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b83"),
			quantity: -3,
			reason: "sold",
			at: new Date(0),
		}),
	]
	let nextId = 0

	const live = Layer.mergeAll(
		Layer.succeed(IdGenerator, {
			nextId: () => Effect.sync(() => `01902d4e-7a1c-7c3f-bf2a-00000000000${++nextId}`),
		}),
		Layer.succeed(Transactor, { run: (effect) => effect }),
		Layer.succeed(OrderRepository, {
			findAll: unused,
			findByPlatformOrderId: unused,
			insert: unused,
			insertShipment: unused,
			findById: () => Effect.sync(() => Option.some(stored)),
			findForUpdate: () => Effect.sync(() => Option.some(stored)),
			update: (_id, patch) =>
				Effect.sync(() => {
					stored = new OrderRecord({ ...stored, status: patch.status ?? stored.status })

					return true
				}),
		}),
		Layer.succeed(StockRepository, {
			findStock: unused,
			findMovements: () => Effect.sync(() => [...movements]),
			insert: (added) =>
				Effect.sync(() => {
					movements.push(...added.map(movement))
				}),
		}),
		Layer.succeed(ProductRepository, {
			setStockTarget: unused,
			update: unused,
			findAll: () => Effect.succeed([]),
			findBySku: unused,
			insert: unused,
		}),
		Layer.succeed(PrintJobRepository, {
			findForUpdate: unused,
			update: unused,
			countPlateRuns: unused,
			findAll: () => Effect.succeed([]),
			findById: unused,
			findByPrinterJobId: unused,
			insert: unused,
		}),
		Layer.succeed(PackagingRepository, {
			findItems: unused,
			insertItem: unused,
			findLines: () => Effect.succeed([]),
			replaceForProduct: unused,
		}),
		Layer.succeed(SettingRepository, { findStored: () => Effect.succeed({}), save: unused }),
	)

	return Effect.forEach(statuses, (status) =>
		Schema.decodeUnknownEffect(UpdateOrderInput)({ id: orderId, status }).pipe(
			Effect.flatMap(updateOrder),
		),
	).pipe(
		Effect.map(() => movements.map(({ reason, quantity }) => [reason, quantity])),
		Effect.provide(live),
	)
}

const soldOnly = [["sold", -3]]
const returnedOnce = [...soldOnly, ["returned", 3]]

describe("updateOrder", () => {
	it.effect("returns the stock of a paid order that is cancelled or refunded", () =>
		Effect.gen(function* () {
			expect(yield* movementsAfter("paid", ["cancelled"])).toStrictEqual(returnedOnce)
			expect(yield* movementsAfter("paid", ["refunded"])).toStrictEqual(returnedOnce)
		}),
	)

	it.effect("returns the stock once however often the order is called off", () =>
		Effect.gen(function* () {
			expect(yield* movementsAfter("paid", ["refunded", "refunded"])).toStrictEqual(returnedOnce)
			expect(yield* movementsAfter("paid", ["cancelled", "paid", "refunded"])).toStrictEqual(
				returnedOnce,
			)
		}),
	)

	it.effect("returns nothing for a parcel that has already left, or for another status", () =>
		Effect.gen(function* () {
			expect(yield* movementsAfter("shipped", ["refunded"])).toStrictEqual(soldOnly)
			expect(yield* movementsAfter("delivered", ["cancelled"])).toStrictEqual(soldOnly)
			expect(yield* movementsAfter("paid", ["shipped"])).toStrictEqual(soldOnly)
		}),
	)
})
