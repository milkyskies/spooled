import { Context, type Effect, type Option } from "effect"
import type {
	OrderId,
	OrderItem,
	OrderRecord,
	OrderStatus,
	PlatformOrderId,
	SaleOrder,
	Shipment,
} from "../models/order"
import type { PlatformId, PlatformKey } from "../models/platform"
import type { DbError } from "./db-error"

export type NewOrder = Pick<
	SaleOrder,
	| "id"
	| "platformId"
	| "platformOrderId"
	| "orderedAt"
	| "status"
	| "itemsTotalYen"
	| "shippingChargedYen"
	| "feeYen"
	| "feeSource"
	| "shipBy"
	| "notes"
>

export type NewOrderItem = Pick<OrderItem, "productId" | "listingId" | "quantity" | "unitPriceYen">

export type NewShipment = Pick<
	Shipment,
	"id" | "orderId" | "method" | "postageYen" | "trackingNumber" | "shippedOn"
>

export type OrderFilter = {
	readonly platform?: PlatformKey
	readonly status?: OrderStatus
	readonly orderedFrom?: Date
	readonly orderedBefore?: Date
}

// An absent key keeps the stored value.
export type OrderPatch = Partial<
	Pick<SaleOrder, "status" | "feeYen" | "feeSource" | "shipBy" | "notes">
>

export class OrderRepository extends Context.Service<
	OrderRepository,
	{
		// Newest order first.
		readonly findAll: (filter: OrderFilter) => Effect.Effect<ReadonlyArray<OrderRecord>, DbError>
		readonly findById: (id: OrderId) => Effect.Effect<Option.Option<OrderRecord>, DbError>
		readonly findByPlatformOrderId: (
			platformId: PlatformId,
			platformOrderId: PlatformOrderId,
		) => Effect.Effect<Option.Option<OrderRecord>, DbError>
		// Locks the row until the surrounding transaction ends, so a status change cannot overwrite one made at the same time.
		readonly findForUpdate: (id: OrderId) => Effect.Effect<Option.Option<SaleOrder>, DbError>
		// False means the platform order id is already stored, and nothing was written.
		readonly insert: (
			order: NewOrder,
			items: ReadonlyArray<NewOrderItem>,
		) => Effect.Effect<boolean, DbError>
		// False means no order has the id.
		readonly update: (id: OrderId, patch: OrderPatch) => Effect.Effect<boolean, DbError>
		readonly insertShipment: (shipment: NewShipment) => Effect.Effect<void, DbError>
	}
>()("OrderRepository") {}
