import { describe, expect, it } from "vitest"
import { groupByWhere } from "@/features/shopping/shopping-groups"
import { ShoppingItem } from "@/models/shopping-item"

const item = (name: string, where: string | undefined) =>
	new ShoppingItem({
		id: name,
		name,
		count: 1,
		reason: undefined,
		where,
		link: undefined,
		designSlug: undefined,
		designName: undefined,
		workshopItemId: undefined,
		addedBy: "moss",
		state: "needed",
		settledAt: undefined,
		createdAt: new Date("2026-12-05T10:00:00+09:00"),
	})

describe("groupByWhere", () => {
	it("puts the same where with other capitals in one group, in where order, with no where last", () => {
		const groups = groupByWhere([
			item("Sponges", "100-yen shop"),
			item("PTFE tube", "Amazon"),
			item("Glue stick", undefined),
			item("Cable ties", "100-Yen Shop "),
		])

		expect(groups.map((group) => [group.where, group.items.map(({ name }) => name)])).toEqual([
			["100-yen shop", ["Sponges", "Cable ties"]],
			["Amazon", ["PTFE tube"]],
			[undefined, ["Glue stick"]],
		])
	})
})
