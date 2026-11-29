import { Data } from "effect"
import type { OrderDetail } from "@/services/api/_generated/spooled"

export type OrderStatus = "paid" | "shipped" | "delivered" | "cancelled" | "refunded"

export interface SoldItem {
	readonly productSku: string
	readonly quantity: number
	readonly unitPriceYen: number
	readonly marginYen: number | undefined
}

export class SoldOrder extends Data.Class<{
	readonly id: string
	readonly platformKey: string
	readonly status: OrderStatus
	readonly netYen: number
	readonly marginYen: number | undefined
	readonly items: ReadonlyArray<SoldItem>
}> {
	static fromApi(dto: OrderDetail): SoldOrder {
		return new SoldOrder({
			id: dto.id,
			platformKey: dto.platformKey,
			status: dto.status,
			netYen: dto.netYen,
			marginYen: dto.marginYen ?? undefined,
			items: dto.items.map((item) => ({
				productSku: item.productSku,
				quantity: item.quantity,
				unitPriceYen: item.unitPriceYen,
				marginYen: item.marginYen ?? undefined,
			})),
		})
	}

	get counted(): boolean {
		return this.status !== "cancelled" && this.status !== "refunded"
	}
}
