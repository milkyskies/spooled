import { Effect, Schema } from "effect"
import { type OrderDetail, OrderStatus } from "../../domain/models/order"
import { PlatformKey } from "../../domain/models/platform"
import { Moment } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import { OrderRepository } from "../../domain/repositories/order-repository"
import { withNet } from "../../domain/services/order-net"

export const ListOrdersInput = Schema.Struct({
	platform: Schema.optionalKey(PlatformKey),
	status: Schema.optionalKey(OrderStatus),
	orderedFrom: Schema.optionalKey(Moment),
	orderedBefore: Schema.optionalKey(Moment),
})
export type ListOrdersInput = typeof ListOrdersInput.Type

export const listOrders = (
	input: ListOrdersInput,
): Effect.Effect<ReadonlyArray<OrderDetail>, DbError, OrderRepository> =>
	Effect.gen(function* () {
		const orders = yield* OrderRepository
		const found = yield* orders.findAll(input)

		return found.map(withNet)
	}).pipe(Effect.withSpan("listOrders"))
