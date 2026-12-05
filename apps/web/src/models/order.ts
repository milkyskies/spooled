import { Data } from "effect"
import type { OrderDetail } from "@/services/api/_generated/spooled"
import type { OrderStatus } from "./sold-order"

export type ShipmentMethod = OrderDetail["shipments"][number]["method"]

export interface OrderItem {
	readonly productId: string
	readonly productSku: string
	readonly listingId: string | undefined
	readonly quantity: number
	readonly unitPriceYen: number
	readonly marginYen: number | undefined
}

export interface Shipment {
	readonly id: string
	readonly method: ShipmentMethod
	readonly postageYen: number
	readonly trackingNumber: string | undefined
	readonly shippedOn: string
}

export class Order extends Data.Class<{
	readonly id: string
	readonly platformKey: string
	readonly platformOrderId: string
	readonly orderedAt: Date
	readonly status: OrderStatus
	readonly itemsTotalYen: number
	readonly shippingChargedYen: number
	readonly feeYen: number
	readonly feeIsActual: boolean
	readonly shipBy: string | undefined
	readonly notes: string | undefined
	readonly items: ReadonlyArray<OrderItem>
	readonly shipments: ReadonlyArray<Shipment>
	readonly netYen: number
	readonly marginYen: number | undefined
}> {
	static fromApi(dto: OrderDetail): Order {
		return new Order({
			id: dto.id,
			platformKey: dto.platformKey,
			platformOrderId: dto.platformOrderId,
			orderedAt: new Date(dto.orderedAt),
			status: dto.status,
			itemsTotalYen: dto.itemsTotalYen,
			shippingChargedYen: dto.shippingChargedYen,
			feeYen: dto.feeYen,
			feeIsActual: dto.feeSource === "actual",
			shipBy: dto.shipBy ?? undefined,
			notes: dto.notes ?? undefined,
			items: dto.items.map((item) => ({
				productId: item.productId,
				productSku: item.productSku,
				listingId: item.listingId ?? undefined,
				quantity: item.quantity,
				unitPriceYen: item.unitPriceYen,
				marginYen: item.marginYen ?? undefined,
			})),
			shipments: dto.shipments.map((shipment) => ({
				id: shipment.id,
				method: shipment.method,
				postageYen: shipment.postageYen,
				trackingNumber: shipment.trackingNumber ?? undefined,
				shippedOn: shipment.shippedOn,
			})),
			netYen: dto.netYen,
			marginYen: dto.marginYen ?? undefined,
		})
	}

	get postageYen(): number {
		return this.shipments.reduce((total, shipment) => total + shipment.postageYen, 0)
	}

	get itemCount(): number {
		return this.items.reduce((count, item) => count + item.quantity, 0)
	}
}
