import { Effect, Option } from "effect"
import type { OrderDetail, OrderId } from "../../domain/models/order"
import { OrderNotFound } from "../../domain/models/order-not-found"
import type { DbError } from "../../domain/repositories/db-error"
import { OrderRepository } from "../../domain/repositories/order-repository"
import type { PackagingRepository } from "../../domain/repositories/packaging-repository"
import type { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import type { ProductRepository } from "../../domain/repositories/product-repository"
import type { SettingRepository } from "../../domain/repositories/setting-repository"
import { priceOrder } from "./price-orders"

export const getOrder = (
	id: OrderId,
): Effect.Effect<
	OrderDetail,
	DbError | OrderNotFound,
	OrderRepository | ProductRepository | PrintJobRepository | PackagingRepository | SettingRepository
> =>
	Effect.gen(function* () {
		const orders = yield* OrderRepository
		const found = yield* orders.findById(id)

		if (Option.isNone(found)) {
			return yield* new OrderNotFound({ id })
		}

		return yield* priceOrder(found.value)
	}).pipe(Effect.withSpan("getOrder", { attributes: { "order.id": id } }))
