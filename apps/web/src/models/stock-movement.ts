import { Data } from "effect"
import type { StockMovementEncoded } from "@/services/api/_generated/spooled"

export type StockMovementReason = StockMovementEncoded["reason"]

export class StockMovement extends Data.Class<{
	readonly id: string
	readonly productId: string
	readonly quantity: number
	readonly reason: StockMovementReason
	readonly printJobId: string | undefined
	readonly orderId: string | undefined
	readonly at: Date
	readonly notes: string | undefined
}> {
	static fromApi(dto: StockMovementEncoded): StockMovement {
		return new StockMovement({
			id: dto.id,
			productId: dto.productId,
			quantity: dto.quantity,
			reason: dto.reason,
			printJobId: dto.printJobId ?? undefined,
			orderId: dto.orderId ?? undefined,
			at: new Date(dto.at),
			notes: dto.notes ?? undefined,
		})
	}
}
