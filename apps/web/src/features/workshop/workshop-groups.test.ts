import { describe, expect, it } from "vitest"
import { type SupplyLevel, WorkshopItem } from "@/models/workshop-item"
import { groupShopping } from "./workshop-groups"

const item = (name: string, level: SupplyLevel | undefined) =>
	new WorkshopItem({
		id: name,
		kind: level ? "supply" : "tool",
		name,
		place: undefined,
		note: undefined,
		level,
	})

describe("groupShopping", () => {
	it("lists what is out before what is low, and nothing else", () => {
		const groups = groupShopping([
			item("acetone", "low"),
			item("calipers", undefined),
			item("glue", "out"),
			item("screws", "have"),
			item("tape", "low"),
		])

		expect(groups.map((group) => [group.level, group.items.map(({ name }) => name)])).toEqual([
			["out", ["glue"]],
			["low", ["acetone", "tape"]],
		])
	})

	it("is empty when every supply is at have", () => {
		expect(groupShopping([item("screws", "have"), item("calipers", undefined)])).toEqual([])
	})
})
