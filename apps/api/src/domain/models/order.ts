import { Schema } from "effect"
import { ListingId, ShipWithinDays } from "./listing"
import { PlatformId, PlatformKey } from "./platform"
import { Quantity } from "./print-job"
import { ProductId } from "./product"
import { CalendarDate, Name, Sku, Yen } from "./values"

export const OrderId = Schema.String.check(Schema.isUUID()).pipe(Schema.brand("OrderId"))
export type OrderId = typeof OrderId.Type

export const PlatformOrderId = Name.pipe(Schema.brand("PlatformOrderId"))
export type PlatformOrderId = typeof PlatformOrderId.Type

export const OrderStatus = Schema.Literals([
	"paid",
	"shipped",
	"delivered",
	"cancelled",
	"refunded",
])
export type OrderStatus = typeof OrderStatus.Type

export const FeeSource = Schema.Literals(["rule", "actual"])
export type FeeSource = typeof FeeSource.Type

export class SaleOrder extends Schema.Class<SaleOrder>("SaleOrder")({
	id: OrderId,
	platformId: PlatformId,
	platformOrderId: PlatformOrderId,
	orderedAt: Schema.Date,
	status: OrderStatus,
	itemsTotalYen: Yen,
	shippingChargedYen: Yen,
	feeYen: Yen,
	feeSource: FeeSource,
	shipBy: Schema.OptionFromNullOr(CalendarDate),
	notes: Schema.OptionFromNullOr(Schema.String),
	createdAt: Schema.Date,
	updatedAt: Schema.Date,
}) {}

export const OrderItem = Schema.Struct({
	productId: ProductId,
	productSku: Sku,
	listingId: Schema.OptionFromNullOr(ListingId),
	quantity: Quantity,
	unitPriceYen: Yen,
	// From the listing the item sold through.
	shipWithinDays: Schema.OptionFromNullOr(ShipWithinDays),
})
export type OrderItem = typeof OrderItem.Type

export const ShipmentId = Schema.String.check(Schema.isUUID()).pipe(Schema.brand("ShipmentId"))
export type ShipmentId = typeof ShipmentId.Type

export const ShipmentMethod = Schema.Literals([
	"yu_packet",
	"click_post",
	"nekopos",
	"yu_pack",
	"other",
])
export type ShipmentMethod = typeof ShipmentMethod.Type

export class Shipment extends Schema.Class<Shipment>("Shipment")({
	id: ShipmentId,
	orderId: OrderId,
	method: ShipmentMethod,
	postageYen: Yen,
	trackingNumber: Schema.OptionFromNullOr(Name),
	shippedOn: CalendarDate,
	createdAt: Schema.Date,
	updatedAt: Schema.Date,
}) {}

export class OrderRecord extends SaleOrder.extend<OrderRecord>("OrderRecord")({
	platformKey: PlatformKey,
	items: Schema.Array(OrderItem),
	shipments: Schema.Array(Shipment),
}) {}

export const OrderDetailItem = Schema.Struct({
	...OrderItem.fields,
	// Null when this item has no print cost, for the same reason as the order's margin.
	marginYen: Schema.OptionFromNullOr(Schema.Int),
})
export type OrderDetailItem = typeof OrderDetailItem.Type

// Postage and fees can exceed what the buyer paid, so a net may be negative. Here shipBy falls back to the listings' shipping time when none was set on the order.
export class OrderDetail extends OrderRecord.extend<OrderDetail>("OrderDetail")({
	items: Schema.Array(OrderDetailItem),
	netYen: Schema.Int,
	// Null when an item has no print cost, because nothing of it was printed in the 12 months before the order.
	marginYen: Schema.OptionFromNullOr(Schema.Int),
}) {}
