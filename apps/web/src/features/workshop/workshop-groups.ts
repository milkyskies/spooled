import type { SupplyLevel, WorkshopItem } from "@/models/workshop-item"

export interface ShoppingGroup {
	readonly level: Exclude<SupplyLevel, "have">
	readonly label: string
	readonly items: ReadonlyArray<WorkshopItem>
}

export const levelLabels: Record<SupplyLevel, string> = {
	have: "Have",
	low: "Low",
	out: "Out",
}

const shoppingLevels = ["out", "low"] as const

// Out comes first, a level with no supplies is left out, and each group keeps the order the items arrived in.
export const groupShopping = (items: ReadonlyArray<WorkshopItem>): ReadonlyArray<ShoppingGroup> =>
	shoppingLevels
		.map((level) => ({
			level,
			label: levelLabels[level],
			items: items.filter((item) => item.level === level),
		}))
		.filter((group) => group.items.length > 0)
