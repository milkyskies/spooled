import { describe, expect, it } from "vitest"
import { nextSort, sortRows, stepSelection } from "@/features/shared/table-sort"

interface Row {
	readonly name: string
	readonly grams: number | undefined
}

const rows: ReadonlyArray<Row> = [
	{ name: "Coaster", grams: 30 },
	{ name: "Bowl", grams: undefined },
	{ name: "Vase", grams: 120 },
	{ name: "Arch", grams: 30 },
]

const names = (sorted: ReadonlyArray<Row>) => sorted.map((row) => row.name)

describe("sorting table rows", () => {
	it("sorts text and numbers in either direction", () => {
		expect(names(sortRows(rows, (row) => row.name, "asc"))).toEqual([
			"Arch",
			"Bowl",
			"Coaster",
			"Vase",
		])
		expect(names(sortRows(rows, (row) => row.grams, "desc"))).toEqual([
			"Vase",
			"Coaster",
			"Arch",
			"Bowl",
		])
	})

	it("keeps rows without a value last in both directions", () => {
		expect(names(sortRows(rows, (row) => row.grams, "asc")).at(-1)).toBe("Bowl")
		expect(names(sortRows(rows, (row) => row.grams, "desc")).at(-1)).toBe("Bowl")
	})

	it("keeps the given order between equal values", () => {
		expect(names(sortRows(rows, (row) => row.grams, "asc"))).toEqual([
			"Coaster",
			"Arch",
			"Vase",
			"Bowl",
		])
	})
})

describe("choosing the next sort", () => {
	it("starts a new column in its own first direction and flips the same column", () => {
		expect(nextSort(undefined, "printed", "desc")).toEqual({
			column: "printed",
			direction: "desc",
		})
		expect(nextSort({ column: "name", direction: "asc" }, "name", "asc")).toEqual({
			column: "name",
			direction: "desc",
		})
		expect(nextSort({ column: "name", direction: "desc" }, "plates", "asc")).toEqual({
			column: "plates",
			direction: "asc",
		})
	})
})

describe("stepping the selection", () => {
	const ids = ["a", "b", "c"]

	it("moves one row and stops at either end", () => {
		expect(stepSelection(ids, "a", "next")).toBe("b")
		expect(stepSelection(ids, "c", "next")).toBe("c")
		expect(stepSelection(ids, "a", "previous")).toBe("a")
		expect(stepSelection(ids, "b", "last")).toBe("c")
	})

	it("chooses the first row when nothing shown is chosen", () => {
		expect(stepSelection(ids, undefined, "next")).toBe("a")
		expect(stepSelection(ids, "gone", "previous")).toBe("a")
		expect(stepSelection([], undefined, "next")).toBeUndefined()
	})
})
