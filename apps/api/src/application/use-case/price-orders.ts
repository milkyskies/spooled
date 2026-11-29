import { Effect } from "effect"
import type { OrderDetail, OrderRecord } from "../../domain/models/order"
import type { DbError } from "../../domain/repositories/db-error"
import { PackagingRepository } from "../../domain/repositories/packaging-repository"
import { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import { ProductRepository } from "../../domain/repositories/product-repository"
import type { SettingRepository } from "../../domain/repositories/setting-repository"
import { orderDetail } from "../../domain/services/order-margin"
import { getSettings } from "./get-settings"

type CostRepositories =
	| ProductRepository
	| PrintJobRepository
	| PackagingRepository
	| SettingRepository

const readCostBooks = Effect.gen(function* () {
	const products = yield* ProductRepository
	const printJobs = yield* PrintJobRepository
	const packaging = yield* PackagingRepository

	return {
		products: yield* products.findAll({}),
		jobs: yield* printJobs.findAll({}),
		packaging: yield* packaging.findLines({}),
		settings: yield* getSettings({}),
	}
})

export const priceOrder = (
	record: OrderRecord,
): Effect.Effect<OrderDetail, DbError, CostRepositories> =>
	readCostBooks.pipe(
		Effect.map((books) => orderDetail(record, books)),
		Effect.withSpan("priceOrder", { attributes: { "order.id": record.id } }),
	)

// Reads the cost records once for all the orders.
export const priceOrders = (
	records: ReadonlyArray<OrderRecord>,
): Effect.Effect<ReadonlyArray<OrderDetail>, DbError, CostRepositories> =>
	readCostBooks.pipe(
		Effect.map((books) => records.map((record) => orderDetail(record, books))),
		Effect.withSpan("priceOrders"),
	)
