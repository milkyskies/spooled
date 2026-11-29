import { Effect, Schema } from "effect"
import type { ProductCost } from "../../domain/models/product-cost"
import type { ProductNotFound } from "../../domain/models/product-not-found"
import { Moment, Sku } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import { ProductRepository } from "../../domain/repositories/product-repository"
import type { SettingRepository } from "../../domain/repositories/setting-repository"
import { productCost } from "../../domain/services/product-cost"
import { getProductBySku } from "./get-product-by-sku"
import { getSettings } from "./get-settings"

export const ProductCostRange = Schema.Struct({
	startedFrom: Schema.optionalKey(Moment),
	startedBefore: Schema.optionalKey(Moment),
})

export const GetProductCostInput = Schema.Struct({
	sku: Sku,
	...ProductCostRange.fields,
})
export type GetProductCostInput = typeof GetProductCostInput.Type

export const getProductCost = (
	input: GetProductCostInput,
): Effect.Effect<
	ProductCost,
	DbError | ProductNotFound,
	ProductRepository | PrintJobRepository | SettingRepository
> =>
	Effect.gen(function* () {
		const products = yield* ProductRepository
		const printJobs = yield* PrintJobRepository
		const { sku, ...range } = input
		const product = yield* getProductBySku(sku)

		const designProducts = yield* products.findAll({ designId: product.designId })
		const jobs = yield* printJobs.findAll(range)
		const settings = yield* getSettings({})

		return productCost({
			product,
			designProductIds: new Set(designProducts.map((sibling) => sibling.id)),
			jobs,
			settings,
		})
	}).pipe(Effect.withSpan("getProductCost", { attributes: { "product.sku": input.sku } }))
