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

		// A SKU that another product retired stays with it, so an order that still sends the old SKU never lands on a new product.
		const insert = (product: NewProduct) =>
			Effect.gen(function* () {
				const retired = yield* wrapDbError(
					db
						.select({ id: productSkuAliasTable.productId })
						.from(productSkuAliasTable)
						.where(eq(productSkuAliasTable.sku, product.sku)),
				)

				if (retired.length > 0) return Option.none<Product>()

				return yield* products.first(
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
			})

		const setStockTarget = (sku: Sku, stockTarget: Product["stockTarget"]) =>
			Effect.gen(function* () {
				const found = yield* findBySku(sku)

				if (Option.isNone(found)) return found

				return yield* products.first(
					db
						.update(productTable)
						.set({ stockTarget: Option.getOrNull(stockTarget), updatedAt: sql`now()` })
						.where(eq(productTable.id, found.value.id))
						.returning(),
				)
			})

		// A SKU never means two products, so a product cannot take one that another holds or retired. Taking back its own old SKU ends that alias.
		const moveSku = (product: Product, sku: Sku) =>
			Effect.gen(function* () {
				const taken = yield* wrapDbError(
					db
						.select({ id: productTable.id })
						.from(productTable)
						.where(and(eq(productTable.sku, sku), ne(productTable.id, product.id))),
				)

				const retired = yield* wrapDbError(
					db
						.select({ id: productSkuAliasTable.productId })
						.from(productSkuAliasTable)
						.where(
							and(
								eq(productSkuAliasTable.sku, sku),
								ne(productSkuAliasTable.productId, product.id),
							),
						),
				)

				if (taken.length > 0 || retired.length > 0) return yield* new DuplicateProductSku({ sku })

				const earlier = yield* wrapDbError(
					db
						.select({ sku: productSkuAliasTable.sku })
						.from(productSkuAliasTable)
						.where(eq(productSkuAliasTable.productId, product.id)),
				)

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
				// The log names a product by its SKU, so the writes to the product stay under it, including any that an earlier name left behind.
				yield* wrapDbError(
					db
						.update(agentWriteTable)
						.set({ subjectRef: sku })
						.where(
							and(
								eq(agentWriteTable.subjectKind, "product"),
								inArray(agentWriteTable.subjectRef, [
									product.sku,
									...earlier.map((alias) => alias.sku),
								]),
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
						.set({
							name: patch.name,
							variant: patch.variant && Option.getOrNull(patch.variant),
							updatedAt: sql`now()`,
						})
						.where(eq(productTable.id, product.id))
						.returning(),
				)
			})

		return ProductRepository.of({ findAll, findBySku, insert, setStockTarget, update })
	}),
)
