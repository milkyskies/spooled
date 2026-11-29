import { Effect, Option, Schema } from "effect"
import { type OrderDetail, OrderId, ShipmentId, ShipmentMethod } from "../../domain/models/order"
import { OrderNotFound } from "../../domain/models/order-not-found"
import { CalendarDate, Name, Yen } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import { OrderRepository } from "../../domain/repositories/order-repository"
import type { PackagingRepository } from "../../domain/repositories/packaging-repository"
import type { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import type { ProductRepository } from "../../domain/repositories/product-repository"
import type { SettingRepository } from "../../domain/repositories/setting-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { IdGenerator } from "../../domain/services/id-generator"
import { getOrder } from "./get-order"

export const RecordShipmentDetails = Schema.Struct({
	method: ShipmentMethod,
	postageYen: Yen.annotate({ description: "What the business paid to send the parcel, in yen." }),
	shippedOn: CalendarDate,
	trackingNumber: Schema.OptionFromOptionalNullOr(Name),
})

export const RecordShipmentInput = Schema.Struct({
	orderId: OrderId.annotate({ description: "The id of the order, from ListOrders." }),
	...RecordShipmentDetails.fields,
})
export type RecordShipmentInput = typeof RecordShipmentInput.Type

const storeShipment = (input: RecordShipmentInput) =>
	Effect.gen(function* () {
		const orders = yield* OrderRepository
		const ids = yield* IdGenerator
		const order = yield* orders.findForUpdate(input.orderId)

		if (Option.isNone(order)) {
			return yield* new OrderNotFound({ id: input.orderId })
		}

		const id = ShipmentId.make(yield* ids.nextId())

		yield* orders.insertShipment({ ...input, id })

		// A later parcel must not move a delivered, cancelled or refunded order back to shipped.
		if (order.value.status !== "paid") return

		yield* orders.update(input.orderId, { status: "shipped" })
	})

export const recordShipment = (
	input: RecordShipmentInput,
): Effect.Effect<
	OrderDetail,
	DbError | OrderNotFound,
	| OrderRepository
	| ProductRepository
	| PrintJobRepository
	| PackagingRepository
	| SettingRepository
	| Transactor
	| IdGenerator
> =>
	Effect.gen(function* () {
		const transactor = yield* Transactor

		yield* transactor.run(storeShipment(input))

		return yield* getOrder(input.orderId)
	}).pipe(Effect.withSpan("recordShipment", { attributes: { "order.id": input.orderId } }))
