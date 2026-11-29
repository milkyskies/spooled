import { Effect, Schema } from "effect"
import type { ProductNotFound } from "../../domain/models/product-not-found"
import { type StockMovement, StockReason } from "../../domain/models/stock"
import { Sku } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import type { ProductRepository } from "../../domain/repositories/product-repository"
import { StockRepository } from "../../domain/repositories/stock-repository"
import { getProductBySku } from "./get-product-by-sku"

export const ListStockMovementsInput = Schema.Struct({
	productSku: Schema.optionalKey(Sku),
	reason: Schema.optionalKey(StockReason),
})
export type ListStockMovementsInput = typeof ListStockMovementsInput.Type

export const listStockMovements = (
	input: ListStockMovementsInput,
): Effect.Effect<
	ReadonlyArray<StockMovement>,
	DbError | ProductNotFound,
	ProductRepository | StockRepository
> =>
	Effect.gen(function* () {
		const stock = yield* StockRepository
		const { productSku, ...filter } = input

		if (productSku === undefined) return yield* stock.findMovements(filter)

		const product = yield* getProductBySku(productSku)

		return yield* stock.findMovements({ ...filter, productId: product.id })
	}).pipe(Effect.withSpan("listStockMovements"))
