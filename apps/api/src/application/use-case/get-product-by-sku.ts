import { Effect, Option } from "effect"
import type { Product } from "../../domain/models/product"
import { ProductNotFound } from "../../domain/models/product-not-found"
import type { Sku } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import { ProductRepository } from "../../domain/repositories/product-repository"

export const getProductBySku = (
	sku: Sku,
): Effect.Effect<Product, DbError | ProductNotFound, ProductRepository> =>
	Effect.gen(function* () {
		const products = yield* ProductRepository
		const found = yield* products.findBySku(sku)

		if (Option.isNone(found)) {
			return yield* new ProductNotFound({ sku })
		}

		return found.value
	}).pipe(Effect.withSpan("getProductBySku", { attributes: { "product.sku": sku } }))
