import { Effect, Schema } from "effect"
import { Tool, Toolkit } from "effect/ai"
import { ListOrdersInput, listOrders } from "../../application/use-case/list-orders"
import { RecordOrderInput, recordOrder } from "../../application/use-case/record-order"
import { RecordShipmentInput, recordShipment } from "../../application/use-case/record-shipment"
import { UpdateOrderInput, updateOrder } from "../../application/use-case/update-order"
import { FeeRuleNotFound } from "../../domain/models/fee-rule-not-found"
import { ListingMismatch } from "../../domain/models/listing-mismatch"
import { ListingNotFound } from "../../domain/models/listing-not-found"
import { OrderDetail } from "../../domain/models/order"
import { OrderNotFound } from "../../domain/models/order-not-found"
import { ProductNotFound } from "../../domain/models/product-not-found"
import type { ListingRepository } from "../../domain/repositories/listing-repository"
import type { OrderRepository } from "../../domain/repositories/order-repository"
import type { PackagingRepository } from "../../domain/repositories/packaging-repository"
import type { PlatformRepository } from "../../domain/repositories/platform-repository"
import type { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import type { ProductRepository } from "../../domain/repositories/product-repository"
import type { SettingRepository } from "../../domain/repositories/setting-repository"
import type { StockRepository } from "../../domain/repositories/stock-repository"
import type { Transactor } from "../../domain/repositories/transactor"
import type { IdGenerator } from "../../domain/services/id-generator"

const RecordOrderTool = Tool.make("RecordOrder", {
	description:
		"Record one paid marketplace order: the platform, its order number, when it was placed, the items by product SKU, what the buyer paid and the day it must ship. The items leave stock, and the platform fee is calculated from the rule in force on the order date, so call UpdateOrder only when the real fee differs. Recording a stored order number again returns the stored order unchanged.",
	parameters: RecordOrderInput,
	success: OrderDetail,
	failure: Schema.Union([ProductNotFound, ListingNotFound, ListingMismatch, FeeRuleNotFound]),
})

const RecordShipmentTool = Tool.make("RecordShipment", {
	description:
		"Record one parcel sent for an order, found by its id from ListOrders: the shipping method, postage in yen, date and tracking number. A paid order becomes shipped. Each call adds a parcel and its postage, so check the order's shipments before recording one.",
	parameters: RecordShipmentInput,
	success: OrderDetail,
	failure: OrderNotFound,
})

const UpdateOrderTool = Tool.make("UpdateOrder", {
	description:
		"Record a change to an order, found by its id from ListOrders: its status (paid, shipped, delivered, cancelled, refunded), the fee the platform really charged, the day it must ship, or its notes. Only the fields you pass change. Changing a paid order to cancelled or refunded puts its items back in stock once, and changing it back does not take them out again. A shipped or delivered order puts nothing back, so use RecordStockMovement if the parcel returns.",
	parameters: UpdateOrderInput,
	success: OrderDetail,
	failure: OrderNotFound,
})

const ListOrdersTool = Tool.make("ListOrders", {
	description:
		"Read the recorded orders, newest first, with their items, shipments, ship date, net and margin in yen. shipBy is the date set on the order, or else the order date plus the shortest shipping days of the listings it sold through, or null. netYen is items plus shipping charged, minus the platform fee and postage. marginYen is the net minus, for each item sold, the product's unit print cost over the 12 months before the order and its packaging cost. It is null when any item had nothing printed in those months. Each item also has its own marginYen: its share of the net, split by item revenue, minus its own unit print cost and packaging. It is null for an item with nothing printed in those months. When every item is known, the item margins add up to the order margin. Both are calculated the same way for cancelled and refunded orders. Filter by platform, status, or order time: orderedFrom is included and orderedBefore is excluded.",
	parameters: ListOrdersInput,
	success: Schema.Struct({ orders: Schema.Array(OrderDetail) }),
}).annotate(Tool.Readonly, true)

export const OrdersToolkit = Toolkit.make(
	RecordOrderTool,
	RecordShipmentTool,
	UpdateOrderTool,
	ListOrdersTool,
)

export const OrdersToolHandlersLive = OrdersToolkit.toLayer(
	Effect.gen(function* () {
		const services = yield* Effect.context<
			| PlatformRepository
			| ProductRepository
			| ListingRepository
			| OrderRepository
			| PrintJobRepository
			| PackagingRepository
			| SettingRepository
			| StockRepository
			| Transactor
			| IdGenerator
		>()

		return {
			RecordOrder: (input) =>
				recordOrder(input).pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
			RecordShipment: (input) =>
				recordShipment(input).pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
			UpdateOrder: (input) =>
				updateOrder(input).pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
			ListOrders: (input) =>
				listOrders(input).pipe(
					Effect.provide(services),
					Effect.orDie,
					Effect.map((orders) => ({ orders })),
				),
		}
	}),
)
