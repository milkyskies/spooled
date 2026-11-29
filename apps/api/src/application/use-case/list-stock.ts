import { Effect, Schema } from "effect"
import type { ProductNotFound } from "../../domain/models/product-not-found"
import type { ProductStock } from "../../domain/models/stock"
import { Sku } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import type { ProductRepository } from "../../domain/repositories/product-repository"
import { StockRepository } from "../../domain/repositories/stock-repository"
import { getProductBySku } from "./get-product-by-sku"

export const ListStockInput = Schema.Struct({
	productSku: Schema.optionalKey(Sku),
})
export type ListStockInput = typeof ListStockInput.Type

export const listStock = (
	input: ListStockInput,
): Effect.Effect<
	ReadonlyArray<ProductStock>,
	DbError | ProductNotFound,
	ProductRepository | StockRepository
> =>
	Effect.gen(function* () {
		const stock = yield* StockRepository

		if (input.productSku === undefined) return yield* stock.findStock({})

		const product = yield* getProductBySku(input.productSku)

		return yield* stock.findStock({ productId: product.id })
	}).pipe(Effect.withSpan("listStock"))
