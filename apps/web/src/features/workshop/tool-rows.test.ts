import { describe, expect, it } from "vitest"
import { type SupplyLevel, WorkshopItem, type WorkshopItemKind } from "@/models/workshop-item"
import { filterTools, type ToolRow } from "./tool-rows"

const row = (name: string, kind: WorkshopItemKind, level?: SupplyLevel): ToolRow => {
	const item = new WorkshopItem({
		id: name,
		kind,
		name,
		place: "Top drawer",
		note: undefined,
		level,
	})

	return {
		source: "item",
		item,
		id: name,
		kind,
		name,
		place: item.place,
		facts: undefined,
		notes: [],
		retired: false,
	}
}

const rows = [
	row("calipers", "tool"),
	row("glue stick", "supply", "out"),
	row("tape", "supply", "have"),
]

describe("filterTools", () => {
	it("keeps every word of the search, in the name or the place", () => {
		expect(
			filterTools(rows, { text: "GLUE drawer", kind: undefined, shopping: false }).map(
				({ name }) => name,
			),
		).toEqual(["glue stick"])
	})

	it("keeps only supplies that are low or out when shopping", () => {
		expect(
			filterTools(rows, { text: "", kind: undefined, shopping: true }).map(({ name }) => name),
		).toEqual(["glue stick"])
	})

	it("keeps one kind", () => {
		expect(
			filterTools(rows, { text: "", kind: "tool", shopping: false }).map(({ name }) => name),
		).toEqual(["calipers"])
	})
})
