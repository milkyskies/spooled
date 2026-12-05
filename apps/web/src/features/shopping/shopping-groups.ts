import type { ShoppingItem } from "@/models/shopping-item"

export interface WhereGroup {
	readonly key: string
	readonly where: string | undefined
	readonly items: ReadonlyArray<ShoppingItem>
}

const whereKey = (where: string | undefined) => where?.trim().toLowerCase() ?? ""

export const noWhere = "Where not set"

export const whereLabel = (group: WhereGroup) => group.where ?? noWhere

// Each adder writes where in their own words, so the same shop with other capitals still lands in one group.
export const groupByWhere = (items: ReadonlyArray<ShoppingItem>): ReadonlyArray<WhereGroup> => {
	const groups = new Map<string, WhereGroup>()

	for (const item of items) {
		const key = whereKey(item.where)
		const group = groups.get(key)

		groups.set(key, {
			key,
			where: group?.where ?? item.where,
			items: [...(group?.items ?? []), item],
		})
	}

	// The items with no where come last, after every shop.
	return [...groups.values()].sort((a, b) =>
		a.key === "" || b.key === "" ? (a.key === "" ? 1 : -1) : a.key.localeCompare(b.key),
	)
}

// The wheres already used, so a new item can pick one instead of writing another spelling.
export const knownWheres = (items: ReadonlyArray<ShoppingItem>): ReadonlyArray<string> =>
	groupByWhere(items).flatMap((group) => (group.where === undefined ? [] : [group.where]))
