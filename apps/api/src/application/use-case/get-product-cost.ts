import { Effect, Option, Schema } from "effect"
import type { PackagingLine } from "../../domain/models/packaging"
import { type CostPart, ProductCostBreakdown } from "../../domain/models/product-cost"
import type { ProductNotFound } from "../../domain/models/product-not-found"
import { Moment, Sku, Yen } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import { PackagingRepository } from "../../domain/repositories/packaging-repository"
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

const boughtPart = (line: PackagingLine): CostPart => ({
	kind: line.kind,
	name: line.name,
	grams: Option.none(),
	quantity: Option.some(line.quantity),
	costYen: Yen.make(line.quantity * line.unitCostYen),
})

export const getProductCost = (
	input: GetProductCostInput,
): Effect.Effect<
	ProductCostBreakdown,
	DbError | ProductNotFound,
	ProductRepository | PrintJobRepository | PackagingRepository | SettingRepository
> =>
	Effect.gen(function* () {
		const products = yield* ProductRepository
		const printJobs = yield* PrintJobRepository
		const packaging = yield* PackagingRepository
		const { sku, ...range } = input
		const product = yield* getProductBySku(sku)

		const designProducts = yield* products.findAll({ designId: product.designId })
		const jobs = yield* printJobs.findAll(range)
		const settings = yield* getSettings({})

		const made = productCost({
			product,
			designProductIds: new Set(designProducts.map((sibling) => sibling.id)),
			jobs,
			settings,
		})
		const lines = yield* packaging.findLines({ productId: product.id })
		const boughtWith = [
			...lines.filter((line) => line.kind === "part"),
			...lines.filter((line) => line.kind === "packaging"),
		].map(boughtPart)

		return new ProductCostBreakdown({
			...made,
			boughtWith,
			totalYen: Option.map(made.unitCostYen, (unit) =>
				Yen.make(unit + boughtWith.reduce((total, part) => total + part.costYen, 0)),
			),
		})
	}).pipe(Effect.withSpan("getProductCost", { attributes: { "product.sku": input.sku } }))
