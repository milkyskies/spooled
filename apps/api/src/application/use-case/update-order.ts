import { Effect, Schema } from "effect"
import { type OrderDetail, OrderId, OrderStatus } from "../../domain/models/order"
import { OrderNotFound } from "../../domain/models/order-not-found"
import { Yen } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import { OrderRepository } from "../../domain/repositories/order-repository"
import { getOrder } from "./get-order"

export const UpdateOrderChanges = Schema.Struct({
	status: Schema.optionalKey(OrderStatus),
	actualFeeYen: Schema.optionalKey(
		Yen.annotate({
			description:
				"The fee the platform really charged, in yen. It replaces the fee estimated from the rule.",
		}),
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

export const updateOrder = (
	input: UpdateOrderInput,
): Effect.Effect<OrderDetail, DbError | OrderNotFound, OrderRepository> =>
	Effect.gen(function* () {
		const orders = yield* OrderRepository
		const { id, actualFeeYen, ...changes } = input
		const fee =
			actualFeeYen === undefined ? {} : { feeYen: actualFeeYen, feeSource: "actual" as const }
		const found = yield* orders.update(id, { ...changes, ...fee })

		if (!found) {
			return yield* new OrderNotFound({ id })
		}

		return yield* getOrder(id)
	}).pipe(Effect.withSpan("updateOrder", { attributes: { "order.id": input.id } }))
