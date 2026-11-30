import { and, asc, desc, eq, getColumns, type SQL, sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Layer, Option } from "effect"
import type { ProductId } from "../../domain/models/product"
import { ProductStock, StockMovement } from "../../domain/models/stock"
import {
	type NewStockMovement,
	type StockMovementFilter,
	StockRepository,
} from "../../domain/repositories/stock-repository"
import { rowReaders, wrapDbError } from "./query"
import { productTable, stockMovementTable } from "./schema"

const movements = rowReaders(StockMovement)
const stocks = rowReaders(ProductStock)

export const StockRepositoryLive = Layer.effect(
	StockRepository,
	Effect.gen(function* () {
		const db = yield* makeWithDefaults()

		const findWhere = (condition: SQL | undefined) =>
			movements.many(
				db
					.select({ ...getColumns(stockMovementTable), productSku: productTable.sku })
					.from(stockMovementTable)
					.innerJoin(productTable, eq(stockMovementTable.productId, productTable.id))
					.where(condition)
					.orderBy(desc(stockMovementTable.at), desc(stockMovementTable.id)),
			)

		const findMovements = (filter: StockMovementFilter) =>
			findWhere(
				and(
					filter.productId && eq(stockMovementTable.productId, filter.productId),
					filter.orderId && eq(stockMovementTable.orderId, filter.orderId),
					filter.printJobId && eq(stockMovementTable.printJobId, filter.printJobId),
					filter.reason && eq(stockMovementTable.reason, filter.reason),
				),
			)

		const findStock = (filter: { readonly productId?: ProductId }) =>
			stocks.many(
				db
					.select({
						productId: productTable.id,
						productSku: productTable.sku,
						productName: productTable.name,
						quantity: sql`coalesce(sum(${stockMovementTable.quantity}), 0)`.mapWith(Number),
					})
					.from(productTable)
					.leftJoin(stockMovementTable, eq(stockMovementTable.productId, productTable.id))
					.where(filter.productId && eq(productTable.id, filter.productId))
					.groupBy(productTable.id)
					.orderBy(asc(productTable.sku)),
			)

		const insert = (added: ReadonlyArray<NewStockMovement>) =>
			Effect.gen(function* () {
				// Drizzle rejects an insert with no rows.
				if (added.length === 0) return

				yield* wrapDbError(
					db.insert(stockMovementTable).values(
						added.map((movement) => ({
							...movement,
							printJobId: Option.getOrNull(movement.printJobId),
							orderId: Option.getOrNull(movement.orderId),
							notes: Option.getOrNull(movement.notes),
						})),
					),
				)
			})

		return StockRepository.of({ findMovements, findStock, insert })
	}),
)
