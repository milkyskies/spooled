import { describe, expect, it } from "vitest"
import { nextSort, sortRows } from "./table-sort"

describe("nextSort", () => {
	it("goes ascending, descending, then back to the list's own order", () => {
		const first = nextSort(undefined, "grams")
		const second = nextSort(first, "grams")

		expect(first).toEqual({ columnId: "grams", direction: "ascending" })
		expect(second).toEqual({ columnId: "grams", direction: "descending" })
		expect(nextSort(second, "grams")).toBeUndefined()
	})

	it("starts ascending on a different column", () => {
		expect(nextSort({ columnId: "grams", direction: "descending" }, "name")).toEqual({
			columnId: "name",
			direction: "ascending",
		})
	})
})

describe("sortRows", () => {
	const rows = [
		{ name: "B", grams: 300 },
		{ name: undefined, grams: 50 },
		{ name: "a10", grams: 1000 },
		{ name: "a2", grams: 120 },
	]

	it("sorts numbers by size", () => {
		expect(sortRows(rows, (row) => row.grams, "descending").map((row) => row.grams)).toEqual([
			1000, 300, 120, 50,
		])
	})

	it("sorts text with numbers in natural order", () => {
		expect(sortRows(rows, (row) => row.name, "ascending").map((row) => row.name)).toEqual([
			"a2",
			"a10",
			"B",
			undefined,
		])
	})

	it("keeps blanks last when descending", () => {
		expect(sortRows(rows, (row) => row.name, "descending").map((row) => row.name)).toEqual([
			"B",
			"a10",
			"a2",
			undefined,
		])
	})
})
