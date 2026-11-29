import { Context, type Effect, type Option } from "effect"
import type { DesignId } from "../models/design"
import type { Product } from "../models/product"
import type { Sku } from "../models/values"
import type { DbError } from "./db-error"

export type NewProduct = Pick<
	Product,
	"id" | "designId" | "sku" | "name" | "variant" | "status" | "stockTarget"
>

export type ProductFilter = {
	readonly designId?: DesignId
}

export class ProductRepository extends Context.Service<
	ProductRepository,
	{
		readonly findAll: (filter: ProductFilter) => Effect.Effect<ReadonlyArray<Product>, DbError>
		readonly findBySku: (sku: Sku) => Effect.Effect<Option.Option<Product>, DbError>
		// None means the SKU is already taken.
		readonly insert: (product: NewProduct) => Effect.Effect<Option.Option<Product>, DbError>
		// None means no product has the SKU.
		readonly setStockTarget: (
			sku: Sku,
			stockTarget: Product["stockTarget"],
		) => Effect.Effect<Option.Option<Product>, DbError>
	}
>()("ProductRepository") {}
