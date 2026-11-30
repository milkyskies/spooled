import { Schema } from "effect"
import { OrderId } from "./order"
import { PrintJobId } from "./print-job-id"
import { ProductId } from "./product"
import { Name, Sku } from "./values"

export const StockMovementId = Schema.String.check(Schema.isUUID()).pipe(
	Schema.brand("StockMovementId"),
)
export type StockMovementId = typeof StockMovementId.Type

export const StockReason = Schema.Literals(["printed", "sold", "returned", "defect", "adjust"])
export type StockReason = typeof StockReason.Type

// The other reasons are written only with the print job or order that caused them, so entering one by hand would count it twice.
export const ManualStockReason = Schema.Literals(["defect", "adjust"])

// Positive comes into stock and negative goes out. The bounds are what a Postgres integer column holds.
export const MovementQuantity = Schema.Int.check(
	Schema.isBetween({ minimum: -2_147_483_647, maximum: 2_147_483_647 }),
	Schema.makeFilter((quantity: number) => quantity !== 0, {
		expected: "a number other than 0",
	}),
)

export class StockMovement extends Schema.Class<StockMovement>("StockMovement")({
	id: StockMovementId,
	productId: ProductId,
	productSku: Sku,
	quantity: MovementQuantity,
	reason: StockReason,
	printJobId: Schema.OptionFromNullOr(PrintJobId),
	orderId: Schema.OptionFromNullOr(OrderId),
	at: Schema.Date,
	notes: Schema.OptionFromNullOr(Schema.String),
	createdAt: Schema.Date,
	updatedAt: Schema.Date,
}) {}

// A negative quantity means more items left than were recorded as coming in, usually a print that was never recorded.
export class ProductStock extends Schema.Class<ProductStock>("ProductStock")({
	productId: ProductId,
	productSku: Sku,
	productName: Name,
	quantity: Schema.Int,
}) {}
