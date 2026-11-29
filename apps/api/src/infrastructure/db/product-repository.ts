import { asc, eq, sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Layer, Option } from "effect"
import { Product } from "../../domain/models/product"
import type { Sku } from "../../domain/models/values"
import {
	type NewProduct,
	type ProductFilter,
	ProductRepository,
} from "../../domain/repositories/product-repository"
import { rowReaders } from "./query"
import { productTable } from "./schema"

const products = rowReaders(Product)

export const ProductRepositoryLive = Layer.effect(
	ProductRepository,
	Effect.gen(function* () {
		const db = yield* makeWithDefaults()

		const findAll = (filter: ProductFilter) =>
			products.many(
				db
					.select()
					.from(productTable)
					.where(filter.designId && eq(productTable.designId, filter.designId))
					.orderBy(asc(productTable.sku)),
			)

		const findBySku = (sku: Sku) =>
			products.first(db.select().from(productTable).where(eq(productTable.sku, sku)))

		const insert = (product: NewProduct) =>
			products.first(
				db
					.insert(productTable)
					.values({
						...product,
						variant: Option.getOrNull(product.variant),
						stockTarget: Option.getOrNull(product.stockTarget),
					})
					.onConflictDoNothing({ target: productTable.sku })
					.returning(),
			)

		const setStockTarget = (sku: Sku, stockTarget: Product["stockTarget"]) =>
			products.first(
				db
					.update(productTable)
					.set({ stockTarget: Option.getOrNull(stockTarget), updatedAt: sql`now()` })
					.where(eq(productTable.sku, sku))
					.returning(),
			)

		return ProductRepository.of({ findAll, findBySku, insert, setStockTarget })
	}),
)
