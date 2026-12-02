import { Data } from "effect"
import type { CompetitorSnapshotEncoded } from "@/services/api/_generated/spooled"

export class CompetitorSnapshot extends Data.Class<{
	readonly id: string
	readonly listingId: string
	readonly shopName: string
	readonly url: string
	readonly title: string
	readonly priceYen: number
	readonly imageUrls: ReadonlyArray<string>
	readonly takenAt: Date
	readonly note: string | undefined
	readonly savedBy: string
}> {
	static fromApi(dto: CompetitorSnapshotEncoded): CompetitorSnapshot {
		return new CompetitorSnapshot({
			id: dto.id,
			listingId: dto.listingId,
			shopName: dto.shopName,
			url: dto.url,
			title: dto.title,
			priceYen: dto.priceYen,
			imageUrls: dto.imageUrls,
			takenAt: new Date(dto.takenAt),
			note: dto.note ?? undefined,
			savedBy: dto.savedBy,
		})
	}
}
