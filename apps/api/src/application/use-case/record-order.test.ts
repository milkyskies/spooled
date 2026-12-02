import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer, Option, Schema } from "effect"
import { DesignId } from "../../domain/models/design"
import { OrderRecord } from "../../domain/models/order"
import { Platform, PlatformFee, PlatformFeeId, PlatformId } from "../../domain/models/platform"
import { Product, ProductId } from "../../domain/models/product"
import { CalendarDate, Sku, Yen } from "../../domain/models/values"
import { ListingRepository } from "../../domain/repositories/listing-repository"
import { OrderRepository } from "../../domain/repositories/order-repository"
import { PackagingRepository } from "../../domain/repositories/packaging-repository"
import { PlatformRepository } from "../../domain/repositories/platform-repository"
import { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import { ProductRepository } from "../../domain/repositories/product-repository"
import { SettingRepository } from "../../domain/repositories/setting-repository"
import { type NewStockMovement, StockRepository } from "../../domain/repositories/stock-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { IdGenerator } from "../../domain/services/id-generator"
import { RecordOrderInput, recordOrder } from "./record-order"

const minne = new Platform({
	id: PlatformId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b40"),
	key: "minne",
	name: "minne",
	createdAt: new Date(0),
	updatedAt: new Date(0),
})

const clip = new Product({
	id: ProductId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b41"),
	designId: DesignId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b42"),
	sku: Sku.make("CABLE-CLIP-WHITE"),
	name: "Cable clip",
	variant: Option.none(),
	status: "active",
	stockTarget: Option.none(),
	createdAt: new Date(0),
	updatedAt: new Date(0),
})

const rule = (id: string, startsOn: string, percentBasisPoints: number) =>
	new PlatformFee({
		id: PlatformFeeId.make(id),
		platformId: minne.id,
		startsOn: CalendarDate.make(startsOn),
		percentBasisPoints,
		fixedYen: Yen.make(0),
		appliesTo: "items_and_shipping",
		createdAt: new Date(0),
		updatedAt: new Date(0),
	})

const rules = [
	rule("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b43", "2026-01-01", 1066),
	rule("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b44", "2026-12-01", 2000),
]

const unused = () => Effect.die("not used")

const makeTestLive = (
	orders: Array<OrderRecord>,
	overrides: {
		readonly lookupMisses?: number
		readonly movements?: Array<NewStockMovement>
	} = {},
) => {
	let nextId = 0
	let misses = overrides.lookupMisses ?? 0
	const storedAs = (platformOrderId: string) =>
		orders.find((order) => order.platformOrderId === platformOrderId)

	return Layer.mergeAll(
		Layer.succeed(IdGenerator, {
			nextId: () => Effect.sync(() => `01902d4e-7a1c-7c3f-bf2a-00000000000${++nextId}`),
		}),
		Layer.succeed(Transactor, { run: (effect) => effect }),
		Layer.succeed(PlatformRepository, {
			findAll: unused,
			findByKey: () => Effect.succeedSome(minne),
			findFees: () => Effect.succeed(rules),
			upsertFee: unused,
		}),
		Layer.succeed(StockRepository, {
			findMovements: unused,
			findStock: unused,
			insert: (added) =>
				Effect.sync(() => {
					overrides.movements?.push(...added)
				}),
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
		Layer.succeed(ProductRepository, {
			setStockTarget: unused,
			update: unused,
			findAll: () => Effect.succeed([clip]),
			findBySku: () => Effect.succeedSome(clip),
			insert: unused,
		}),
		Layer.succeed(ListingRepository, {
			lock: unused,
			keepShopText: unused,
			findAll: unused,
			findById: unused,
			insert: unused,
			update: unused,
			upsertPrice: unused,
		}),
		Layer.succeed(OrderRepository, {
			findAll: unused,
			findById: unused,
			findForUpdate: unused,
			update: unused,
			insertShipment: unused,
			findByPlatformOrderId: (_platformId, platformOrderId) =>
				Effect.sync(() => {
					if (misses-- > 0) return Option.none()

					return Option.fromNullishOr(storedAs(platformOrderId))
				}),
			insert: (order, items) =>
				Effect.sync(() => {
					if (storedAs(order.platformOrderId)) return false

					orders.push(
						new OrderRecord({
							...order,
							platformKey: minne.key,
							items: items.map((item) => ({
								...item,
								productSku: clip.sku,
								shipWithinDays: Option.none(),
							})),
							shipments: [],
							createdAt: new Date(0),
							updatedAt: new Date(0),
						}),
					)

					return true
				}),
		}),
	)
}

const order = (fields: Partial<typeof RecordOrderInput.Encoded> = {}) =>
	Schema.decodeUnknownEffect(RecordOrderInput)({
		platform: "minne",
		platformOrderId: "M-1001",
		orderedAt: "2026-11-29T10:00:00+09:00",
		items: [{ productSku: "CABLE-CLIP-WHITE", quantity: 3, unitPriceYen: 500 }],
		shippingChargedYen: 210,
		...fields,
	})

describe("recordOrder", () => {
	it.effect("totals the items and stores the fee on items plus shipping", () =>
		Effect.gen(function* () {
			const stored = yield* recordOrder(yield* order())

			expect(stored).toMatchObject({
				status: "paid",
				itemsTotalYen: 1500,
				feeYen: 182,
				feeSource: "rule",
				netYen: 1528,
			})
		}).pipe(Effect.provide(makeTestLive([]))),
	)

	it.effect("charges the fee on a discounted total when one is given", () =>
		Effect.gen(function* () {
			const stored = yield* recordOrder(yield* order({ itemsTotalYen: 1200 }))

			expect(stored).toMatchObject({ itemsTotalYen: 1200, feeYen: 150 })
		}).pipe(Effect.provide(makeTestLive([]))),
	)

	// 15:30 UTC on 30 November is already 1 December in Japan.
	it.effect("takes the rule in force on the Japanese order date", () =>
		Effect.gen(function* () {
			const stored = yield* recordOrder(yield* order({ orderedAt: "2026-11-30T15:30:00Z" }))

			expect(stored.feeYen).toBe(342)
		}).pipe(Effect.provide(makeTestLive([]))),
	)

	it.effect("refuses an order dated before every fee rule and stores nothing", () => {
		const orders: Array<OrderRecord> = []

		return Effect.gen(function* () {
			const input = yield* order({ orderedAt: "2025-12-31T10:00:00+09:00" })
			const error = yield* Effect.flip(recordOrder(input))

			expect(error._tag).toBe("FeeRuleNotFound")
			expect(orders).toHaveLength(0)
		}).pipe(Effect.provide(makeTestLive(orders)))
	})

	it.effect("returns the stored order unchanged when its platform order id repeats", () => {
		const orders: Array<OrderRecord> = []
		const movements: Array<NewStockMovement> = []

		return Effect.gen(function* () {
			const first = yield* recordOrder(yield* order())
			const second = yield* recordOrder(
				yield* order({ shippingChargedYen: 999, orderedAt: "2026-12-05T10:00:00+09:00" }),
			)

			expect(second).toStrictEqual(first)
			expect(orders).toHaveLength(1)
			expect(movements.map((movement) => movement.quantity)).toStrictEqual([-3])
		}).pipe(Effect.provide(makeTestLive(orders, { movements })))
	})

	// Two agents reading the same email can both find nothing stored, and then only the insert can tell them apart.
	it.effect("returns the first order when it is stored between the lookup and the insert", () => {
		const orders: Array<OrderRecord> = []

		return Effect.gen(function* () {
			const first = yield* recordOrder(yield* order())
			const second = yield* recordOrder(yield* order({ shippingChargedYen: 999 })).pipe(
				Effect.provide(makeTestLive(orders, { lookupMisses: 1 })),
			)

			expect(second).toStrictEqual(first)
			expect(orders).toHaveLength(1)
		}).pipe(Effect.provide(makeTestLive(orders)))
	})
})
