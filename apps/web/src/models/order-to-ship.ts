import { Data } from "effect"
import type { OrderDetail } from "@/services/api/_generated/spooled"

export interface OrderLine {
	readonly productSku: string
	readonly quantity: number
}

export class OrderToShip extends Data.Class<{
	readonly id: string
	readonly platformKey: string
	readonly platformOrderId: string
	readonly orderedAt: Date
	readonly shipBy: string | undefined
	readonly lines: ReadonlyArray<OrderLine>
}> {
	static fromApi(dto: OrderDetail): OrderToShip {
		return new OrderToShip({
			id: dto.id,
			platformKey: dto.platformKey,
			platformOrderId: dto.platformOrderId,
			orderedAt: new Date(dto.orderedAt),
			shipBy: dto.shipBy ?? undefined,
			lines: dto.items.map((item) => ({ productSku: item.productSku, quantity: item.quantity })),
		})
	}
}
