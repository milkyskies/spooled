import { Effect, Option, Schema } from "effect"
import { type Product, StockTarget } from "../../domain/models/product"
import { ProductNotFound } from "../../domain/models/product-not-found"
import { Sku } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import { ProductRepository } from "../../domain/repositories/product-repository"

export const SetStockTargetDetails = Schema.Struct({
	stockTarget: Schema.OptionFromNullOr(
		StockTarget.annotate({
			description: "How many finished items to keep in stock. Pass null to keep none.",
		}),
	),
})

export const SetStockTargetInput = Schema.Struct({
	sku: Sku,
	...SetStockTargetDetails.fields,
})
export type SetStockTargetInput = typeof SetStockTargetInput.Type

export const setStockTarget = (
	input: SetStockTargetInput,
): Effect.Effect<Product, DbError | ProductNotFound, ProductRepository> =>
	Effect.gen(function* () {
		const products = yield* ProductRepository
		const updated = yield* products.setStockTarget(input.sku, input.stockTarget)

		if (Option.isNone(updated)) {
			return yield* new ProductNotFound({ sku: input.sku })
		}

		return updated.value
	}).pipe(Effect.withSpan("setStockTarget", { attributes: { "product.sku": input.sku } }))
