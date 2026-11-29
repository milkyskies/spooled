import { Schema } from "effect"
import { Quantity } from "./print-job"
import { ProductId } from "./product"
import { Name, Sku, Yen } from "./values"

export const PackagingItemId = Schema.String.check(Schema.isUUID()).pipe(
	Schema.brand("PackagingItemId"),
)
export type PackagingItemId = typeof PackagingItemId.Type

export class PackagingItem extends Schema.Class<PackagingItem>("PackagingItem")({
	id: PackagingItemId,
	name: Name,
	unitCostYen: Yen,
	notes: Schema.OptionFromNullOr(Schema.String),
	createdAt: Schema.Date,
	updatedAt: Schema.Date,
}) {}

// One packaging item a product ships with, priced at what the item costs now.
export const PackagingLine = Schema.Struct({
	productId: ProductId,
	packagingItemId: PackagingItemId,
	name: Name,
	quantity: Quantity,
	unitCostYen: Yen,
})
export type PackagingLine = typeof PackagingLine.Type

export class ProductPackaging extends Schema.Class<ProductPackaging>("ProductPackaging")({
	productId: ProductId,
	productSku: Sku,
	items: Schema.Array(PackagingLine),
	// The packaging cost of one item of the product.
	costYen: Yen,
}) {}
