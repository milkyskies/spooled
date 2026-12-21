import { Context, type Effect, type Option } from "effect"
import type { DesignId } from "../models/design"
import type { DuplicateProductSku } from "../models/duplicate-product-sku"
import type { Product } from "../models/product"
import type { Sku } from "../models/values"
import type { DbError } from "./db-error"

export type NewProduct = Pick<
	Product,
	"id" | "designId" | "sku" | "name" | "variant" | "status" | "stockTarget"
>

export type ProductPatch = {
	readonly name?: Product["name"] | undefined
	readonly variant?: Product["variant"] | undefined
	readonly sku?: Sku | undefined
}

export type ProductFilter = {
	readonly designId?: DesignId
}

export class ProductRepository extends Context.Service<
	ProductRepository,
	{
		readonly findAll: (filter: ProductFilter) => Effect.Effect<ReadonlyArray<Product>, DbError>
		// A SKU the product held before a rename finds it too.
		readonly findBySku: (sku: Sku) => Effect.Effect<Option.Option<Product>, DbError>
		// None means the SKU is already taken.
		readonly insert: (product: NewProduct) => Effect.Effect<Option.Option<Product>, DbError>
		// None means no product has the SKU.
		readonly setStockTarget: (
			sku: Sku,
			stockTarget: Product["stockTarget"],
		) => Effect.Effect<Option.Option<Product>, DbError>
		// None means no product has the SKU. A new SKU moves the old one to an alias and moves the log of who wrote to the product with it, so run it in a transaction. DuplicateProductSku means another product holds the new SKU.
		readonly update: (
			sku: Sku,
			patch: ProductPatch,
		) => Effect.Effect<Option.Option<Product>, DbError | DuplicateProductSku>
	}
>()("ProductRepository") {}
