import { Schema } from "effect"
import { DesignId } from "./design"
import { Name, Sku } from "./values"

export const ProductId = Schema.String.check(Schema.isUUID()).pipe(Schema.brand("ProductId"))
export type ProductId = typeof ProductId.Type

export const ProductStatus = Schema.Literals(["active", "retired"])
export type ProductStatus = typeof ProductStatus.Type

export class Product extends Schema.Class<Product>("Product")({
	id: ProductId,
	designId: DesignId,
	sku: Sku,
	name: Name,
	variant: Schema.OptionFromNullOr(Name),
	status: ProductStatus,
	createdAt: Schema.Date,
	updatedAt: Schema.Date,
}) {}
