import { Effect, Schema } from "effect"
import { type OrderDetail, OrderStatus } from "../../domain/models/order"
import { PlatformKey } from "../../domain/models/platform"
import { Moment } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import { OrderRepository } from "../../domain/repositories/order-repository"
import type { PackagingRepository } from "../../domain/repositories/packaging-repository"
import type { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import type { ProductRepository } from "../../domain/repositories/product-repository"
import type { SettingRepository } from "../../domain/repositories/setting-repository"
import { priceOrders } from "./price-orders"

export const ListOrdersInput = Schema.Struct({
	platform: Schema.optionalKey(PlatformKey),
	status: Schema.optionalKey(OrderStatus),
	orderedFrom: Schema.optionalKey(Moment),
	orderedBefore: Schema.optionalKey(Moment),
})
export type ListOrdersInput = typeof ListOrdersInput.Type

export const listOrders = (
	input: ListOrdersInput,
): Effect.Effect<
	ReadonlyArray<OrderDetail>,
	DbError,
	OrderRepository | ProductRepository | PrintJobRepository | PackagingRepository | SettingRepository
> =>
	Effect.gen(function* () {
		const orders = yield* OrderRepository
		const found = yield* orders.findAll(input)

		return yield* priceOrders(found)
	}).pipe(Effect.withSpan("listOrders"))
