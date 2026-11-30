import { Data } from "effect"
import type { WorkshopItemEncoded } from "@/services/api/_generated/spooled"

export type WorkshopItemKind = "equipment" | "tool" | "supply"

export type SupplyLevel = "have" | "low" | "out"

export class WorkshopItem extends Data.Class<{
	readonly id: string
	readonly kind: WorkshopItemKind
	readonly name: string
	readonly place: string | undefined
	readonly note: string | undefined
	readonly level: SupplyLevel | undefined
}> {
	static fromApi(dto: WorkshopItemEncoded): WorkshopItem {
		return new WorkshopItem({
			id: dto.id,
			kind: dto.kind,
			name: dto.name,
			place: dto.place ?? undefined,
			note: dto.note ?? undefined,
			level: dto.level ?? undefined,
		})
	}
}
