import { Data } from "effect"
import type { ShoppingItemEncoded } from "@/services/api/_generated/spooled"

export type ShoppingItemState = "needed" | "bought" | "dropped"

export class ShoppingItem extends Data.Class<{
	readonly id: string
	readonly name: string
	readonly count: number
	readonly reason: string | undefined
	readonly where: string | undefined
	readonly link: string | undefined
	readonly designSlug: string | undefined
	readonly designName: string | undefined
	readonly workshopItemId: string | undefined
	readonly addedBy: string
	readonly state: ShoppingItemState
	readonly settledAt: Date | undefined
	readonly createdAt: Date
}> {
	static fromApi(dto: ShoppingItemEncoded): ShoppingItem {
		return new ShoppingItem({
			id: dto.id,
			name: dto.name,
			count: dto.count,
			reason: dto.reason ?? undefined,
			where: dto.where ?? undefined,
			link: dto.link ?? undefined,
			designSlug: dto.designSlug ?? undefined,
			designName: dto.designName ?? undefined,
			workshopItemId: dto.workshopItemId ?? undefined,
			addedBy: dto.addedBy,
			state: dto.state,
			settledAt: dto.settledAt === null ? undefined : new Date(dto.settledAt),
			createdAt: new Date(dto.createdAt),
		})
	}
}
