import { Effect, Option } from "effect"
import type { OrderDetail, OrderId } from "../../domain/models/order"
import { OrderNotFound } from "../../domain/models/order-not-found"
import type { DbError } from "../../domain/repositories/db-error"
import { OrderRepository } from "../../domain/repositories/order-repository"
import { withNet } from "../../domain/services/order-net"

export const getOrder = (
	id: OrderId,
): Effect.Effect<OrderDetail, DbError | OrderNotFound, OrderRepository> =>
	Effect.gen(function* () {
		const orders = yield* OrderRepository
		const found = yield* orders.findById(id)

		if (Option.isNone(found)) {
			return yield* new OrderNotFound({ id })
		}

		return withNet(found.value)
	}).pipe(Effect.withSpan("getOrder", { attributes: { "order.id": id } }))
