import { and, asc, eq, inArray, ne, or, sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Layer, Option } from "effect"
import { DuplicateProductSku } from "../../domain/models/duplicate-product-sku"
import { Product } from "../../domain/models/product"
import type { Sku } from "../../domain/models/values"
import {
	type NewProduct,
	type ProductFilter,
	type ProductPatch,
	ProductRepository,
} from "../../domain/repositories/product-repository"
import { rowReaders, wrapDbError } from "./query"
import { agentWriteTable, productSkuAliasTable, productTable } from "./schema"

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
			products.first(
				db
					.select()
					.from(productTable)
					.where(
						or(
							eq(productTable.sku, sku),
							inArray(
								productTable.id,
								db
									.select({ id: productSkuAliasTable.productId })
									.from(productSkuAliasTable)
									.where(eq(productSkuAliasTable.sku, sku)),
							),
						),
					),
			)

		const insert = (product: NewProduct) =>
			Effect.gen(function* () {
				const inserted = yield* products.first(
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

				if (Option.isNone(inserted)) return inserted

				yield* wrapDbError(
					db.delete(productSkuAliasTable).where(eq(productSkuAliasTable.sku, product.sku)),
				)

				return inserted
			})

		const setStockTarget = (sku: Sku, stockTarget: Product["stockTarget"]) =>
			products.first(
				db
					.update(productTable)
					.set({ stockTarget: Option.getOrNull(stockTarget), updatedAt: sql`now()` })
					.where(eq(productTable.sku, sku))
					.returning(),
			)

		// A product that takes a SKU ends the alias of that SKU, so a SKU never means two products.
		const moveSku = (product: Product, sku: Sku) =>
			Effect.gen(function* () {
				const taken = yield* wrapDbError(
					db
						.select({ id: productTable.id })
						.from(productTable)
						.where(and(eq(productTable.sku, sku), ne(productTable.id, product.id))),
				)

				if (taken.length > 0) return yield* new DuplicateProductSku({ sku })

				yield* wrapDbError(
					db.update(productTable).set({ sku }).where(eq(productTable.id, product.id)),
				)
				yield* wrapDbError(db.delete(productSkuAliasTable).where(eq(productSkuAliasTable.sku, sku)))
				yield* wrapDbError(
					db
						.insert(productSkuAliasTable)
						.values({ sku: product.sku, productId: product.id })
						.onConflictDoUpdate({
							target: productSkuAliasTable.sku,
							set: { productId: product.id, updatedAt: sql`now()` },
						}),
				)
				// The log names a product by its SKU, so the writes to the product stay under it.
				yield* wrapDbError(
					db
						.update(agentWriteTable)
						.set({ subjectRef: sku })
						.where(
							and(
								eq(agentWriteTable.subjectKind, "product"),
								eq(agentWriteTable.subjectRef, product.sku),
							),
						),
				)
			})

		// Drizzle leaves a column untouched when its value is undefined.
		const update = (sku: Sku, patch: ProductPatch) =>
			Effect.gen(function* () {
				const found = yield* findBySku(sku)

				if (Option.isNone(found)) return found

				const product = found.value

				if (patch.sku !== undefined && patch.sku !== product.sku) {
					yield* moveSku(product, patch.sku)
				}

				return yield* products.first(
					db
						.update(productTable)
						.set({ name: patch.name, updatedAt: sql`now()` })
						.where(eq(productTable.id, product.id))
						.returning(),
				)
			})

		return ProductRepository.of({ findAll, findBySku, insert, setStockTarget, update })
	}),
)
