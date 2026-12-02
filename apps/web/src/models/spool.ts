import { Data } from "effect"
import type { ListedSpool } from "@/services/api/_generated/spooled"

export type SpoolStatus = "sealed" | "open" | "empty"

export class Spool extends Data.Class<{
	readonly id: string
	readonly filamentKey: string
	readonly shop: string
	readonly purchasedOn: string
	readonly priceYen: number
	readonly netGrams: number
	readonly remainingGrams: number
	readonly status: SpoolStatus
	// The Japan date of the last drying cycle seen with this spool in the AMS.
	readonly lastDriedOn: string | undefined
}> {
	static fromApi(dto: ListedSpool): Spool {
		return new Spool({
			id: dto.id,
			filamentKey: dto.filamentKey,
			shop: dto.shop,
			purchasedOn: dto.purchasedOn,
			priceYen: dto.priceYen,
			netGrams: dto.netGrams,
			remainingGrams: dto.remainingGrams,
			status: dto.status,
			lastDriedOn: dto.lastDriedOn ?? undefined,
		})
	}
}
