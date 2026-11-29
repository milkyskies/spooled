import { and, asc, desc, eq, getColumns, gte, inArray, lt, type SQL, sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Layer, Option, Schema, Struct } from "effect"
import {
	OrderId,
	OrderItem,
	OrderRecord,
	type PlatformOrderId,
	SaleOrder,
	Shipment,
} from "../../domain/models/order"
import { type PlatformId, PlatformKey } from "../../domain/models/platform"
import {
	type NewOrder,
	type NewOrderItem,
	type NewShipment,
	type OrderFilter,
	type OrderPatch,
	OrderRepository,
} from "../../domain/repositories/order-repository"
import { rowReaders, wrapDbError } from "./query"
import {
	listingTable,
	platformTable,
	productTable,
	saleOrderItemTable,
	saleOrderTable,
	shipmentTable,
} from "./schema"

const saleOrders = rowReaders(SaleOrder)
const listedOrders = rowReaders(Schema.Struct({ ...SaleOrder.fields, platformKey: PlatformKey }))
const orderItems = rowReaders(Schema.Struct({ orderId: OrderId, ...OrderItem.fields }))
const shipments = rowReaders(Shipment)

export const OrderRepositoryLive = Layer.effect(
	OrderRepository,
	Effect.gen(function* () {
		const db = yield* makeWithDefaults()

		const findWhere = (condition: SQL | undefined) =>
			Effect.gen(function* () {
				const found = yield* listedOrders.many(
					db
						.select({ ...getColumns(saleOrderTable), platformKey: platformTable.key })
						.from(saleOrderTable)
						.innerJoin(platformTable, eq(saleOrderTable.platformId, platformTable.id))
						.where(condition)
						.orderBy(desc(saleOrderTable.orderedAt), desc(saleOrderTable.id)),
				)
				const ids = found.map((order) => order.id)

				const items = yield* orderItems.many(
					db
						.select({
							orderId: saleOrderItemTable.orderId,
							productId: saleOrderItemTable.productId,
							productSku: productTable.sku,
							listingId: saleOrderItemTable.listingId,
							quantity: saleOrderItemTable.quantity,
							unitPriceYen: saleOrderItemTable.unitPriceYen,
							shipWithinDays: listingTable.shipWithinDays,
						})
						.from(saleOrderItemTable)
						.innerJoin(productTable, eq(saleOrderItemTable.productId, productTable.id))
						.leftJoin(listingTable, eq(saleOrderItemTable.listingId, listingTable.id))
						.where(inArray(saleOrderItemTable.orderId, ids))
						.orderBy(asc(productTable.sku)),
				)
				const sent = yield* shipments.many(
					db
						.select()
						.from(shipmentTable)
						.where(inArray(shipmentTable.orderId, ids))
						.orderBy(asc(shipmentTable.shippedOn), asc(shipmentTable.id)),
				)

				return found.map(
					(order) =>
						new OrderRecord({
							...order,
							items: items
								.filter((item) => item.orderId === order.id)
								.map(Struct.omit(["orderId"])),
							shipments: sent.filter((shipment) => shipment.orderId === order.id),
						}),
				)
			})

		const findOne = (condition: SQL | undefined) =>
			findWhere(condition).pipe(Effect.map((found) => Option.fromNullishOr(found[0])))

		const findAll = (filter: OrderFilter) =>
			findWhere(
				and(
					filter.platform && eq(platformTable.key, filter.platform),
					filter.status && eq(saleOrderTable.status, filter.status),
					filter.orderedFrom && gte(saleOrderTable.orderedAt, filter.orderedFrom),
					filter.orderedBefore && lt(saleOrderTable.orderedAt, filter.orderedBefore),
				),
			)

		const findById = (id: OrderId) => findOne(eq(saleOrderTable.id, id))

		const findByPlatformOrderId = (platformId: PlatformId, platformOrderId: PlatformOrderId) =>
			findOne(
				and(
					eq(saleOrderTable.platformId, platformId),
					eq(saleOrderTable.platformOrderId, platformOrderId),
				),
			)

		const findForUpdate = (id: OrderId) =>
			saleOrders.first(
				db.select().from(saleOrderTable).where(eq(saleOrderTable.id, id)).for("update"),
			)

		const insert = (order: NewOrder, items: ReadonlyArray<NewOrderItem>) =>
			wrapDbError(
				Effect.gen(function* () {
					const inserted = yield* db
						.insert(saleOrderTable)
						.values({
							...order,
							shipBy: Option.getOrNull(order.shipBy),
							notes: Option.getOrNull(order.notes),
						})
						.onConflictDoNothing({
							target: [saleOrderTable.platformId, saleOrderTable.platformOrderId],
						})
						.returning({ id: saleOrderTable.id })

					if (inserted.length === 0) return false

					yield* db.insert(saleOrderItemTable).values(
						items.map((item) => ({
							...item,
							listingId: Option.getOrNull(item.listingId),
							orderId: order.id,
						})),
					)

					return true
				}),
			)

		// Drizzle leaves a column untouched when its value is undefined.
		const update = (id: OrderId, patch: OrderPatch) =>
			wrapDbError(
				db
					.update(saleOrderTable)
					.set({
						status: patch.status,
						feeYen: patch.feeYen,
						feeSource: patch.feeSource,
						shipBy: patch.shipBy && Option.getOrNull(patch.shipBy),
						notes: patch.notes && Option.getOrNull(patch.notes),
						updatedAt: sql`now()`,
					})
					.where(eq(saleOrderTable.id, id))
					.returning({ id: saleOrderTable.id })
					.pipe(Effect.map((updated) => updated.length > 0)),
			)

		const insertShipment = (shipment: NewShipment) =>
			wrapDbError(
				db
					.insert(shipmentTable)
					.values({ ...shipment, trackingNumber: Option.getOrNull(shipment.trackingNumber) })
					.pipe(Effect.asVoid),
			)

		return OrderRepository.of({
			findAll,
			findById,
			findByPlatformOrderId,
			findForUpdate,
			insert,
			update,
			insertShipment,
		})
	}),
)
