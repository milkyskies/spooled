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
import type { PlatformRepository } from "../../domain/repositories/platform-repository"
import type { ProductRepository } from "../../domain/repositories/product-repository"
import type { Transactor } from "../../domain/repositories/transactor"
import type { IdGenerator } from "../../domain/services/id-generator"

const RecordOrderTool = Tool.make("RecordOrder", {
	description:
		"Record one paid marketplace order: the platform, its order number, when it was placed, the items by product SKU and what the buyer paid. The platform fee is calculated from the rule in force on the order date, so call UpdateOrder only when the real fee differs. Recording a stored order number again returns the stored order unchanged.",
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
		"Record a change to an order, found by its id from ListOrders: its status (paid, shipped, delivered, cancelled, refunded), the fee the platform really charged, or its notes. Only the fields you pass change.",
	parameters: UpdateOrderInput,
	success: OrderDetail,
	failure: OrderNotFound,
})

const ListOrdersTool = Tool.make("ListOrders", {
	description:
		"Read the recorded orders, newest first, with their items, shipments and net in yen: items plus shipping charged, minus the platform fee and postage. Product cost is not subtracted, and the net is calculated the same way for cancelled and refunded orders. Filter by platform, status, or order time: orderedFrom is included and orderedBefore is excluded.",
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
