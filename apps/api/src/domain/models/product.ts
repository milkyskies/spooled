import { Schema } from "effect"
import { DesignId } from "./design"
import { Name, Sku } from "./values"

export const ProductId = Schema.String.check(Schema.isUUID()).pipe(Schema.brand("ProductId"))
export type ProductId = typeof ProductId.Type

export const ProductStatus = Schema.Literals(["active", "retired"])
export type ProductStatus = typeof ProductStatus.Type

// The upper bound is the largest value a Postgres integer column holds.
export const StockTarget = Schema.Int.check(
	Schema.isBetween({ minimum: 0, maximum: 2_147_483_647 }),
)

export class Product extends Schema.Class<Product>("Product")({
	id: ProductId,
	designId: DesignId,
	sku: Sku,
	name: Name,
	variant: Schema.OptionFromNullOr(Name),
	status: ProductStatus,
	// How many to keep in stock. None means none.
	stockTarget: Schema.OptionFromNullOr(StockTarget),
	createdAt: Schema.Date,
	updatedAt: Schema.Date,
}) {}
