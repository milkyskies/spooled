import { Effect, Option, Schema } from "effect"
import { type OrderDetail, OrderId, OrderStatus } from "../../domain/models/order"
import { OrderNotFound } from "../../domain/models/order-not-found"
import { CalendarDate, Yen } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import { OrderRepository } from "../../domain/repositories/order-repository"
import type { PackagingRepository } from "../../domain/repositories/packaging-repository"
import type { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import type { ProductRepository } from "../../domain/repositories/product-repository"
import type { SettingRepository } from "../../domain/repositories/setting-repository"
import type { StockRepository } from "../../domain/repositories/stock-repository"
import { Transactor } from "../../domain/repositories/transactor"
import type { IdGenerator } from "../../domain/services/id-generator"
import { getOrder } from "./get-order"
import { returnOrderStock } from "./return-order-stock"

export const UpdateOrderChanges = Schema.Struct({
	status: Schema.optionalKey(OrderStatus),
	actualFeeYen: Schema.optionalKey(
		Yen.annotate({
			description:
				"The fee the platform really charged, in yen. It replaces the fee estimated from the rule.",
		}),
	),
	shipBy: Schema.optionalKey(
		Schema.OptionFromNullOr(
			CalendarDate.annotate({
				description:
					"The day the order must ship. Omit to keep it. Pass null to go back to the listings' shipping days.",
			}),
		),
	),
	notes: Schema.optionalKey(
		Schema.OptionFromNullOr(
			Schema.String.annotate({
				description: "Omit to keep the current notes. Pass null to clear them.",
			}),
		),
	),
})

export const UpdateOrderInput = Schema.Struct({
	id: OrderId.annotate({ description: "The id of the order, from ListOrders." }),
	...UpdateOrderChanges.fields,
})
export type UpdateOrderInput = typeof UpdateOrderInput.Type

// Runs inside one transaction, so the new status and the stock it releases commit together or not at all.
const storeChanges = (input: UpdateOrderInput) =>
	Effect.gen(function* () {
		const orders = yield* OrderRepository
		const { id, actualFeeYen, ...changes } = input
		const fee =
			actualFeeYen === undefined ? {} : { feeYen: actualFeeYen, feeSource: "actual" as const }
		const current = yield* orders.findForUpdate(id)

		if (Option.isNone(current)) {
			return yield* new OrderNotFound({ id })
		}

		yield* orders.update(id, { ...changes, ...fee })

		const callsOff = changes.status === "cancelled" || changes.status === "refunded"

		// Only a paid order still has its items on the shelf. A shipped or delivered parcel has left, so its stock is corrected by hand if it comes back.
		if (current.value.status !== "paid" || !callsOff) return

		yield* returnOrderStock(id)
	})

export const updateOrder = (
	input: UpdateOrderInput,
): Effect.Effect<
	OrderDetail,
	DbError | OrderNotFound,
	| OrderRepository
	| ProductRepository
	| PrintJobRepository
	| PackagingRepository
	| SettingRepository
	| StockRepository
	| Transactor
	| IdGenerator
> =>
	Effect.gen(function* () {
		const transactor = yield* Transactor

		yield* transactor.run(storeChanges(input))

		return yield* getOrder(input.id)
	}).pipe(Effect.withSpan("updateOrder", { attributes: { "order.id": input.id } }))
