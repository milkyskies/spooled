import { describe, expect, it } from "vitest"
import { compareText, nextSort, sortRows } from "@/features/shared/table-sort"

describe("nextSort", () => {
	it("starts a new column from the smallest", () => {
		expect(nextSort({ column: "price", direction: "descending" }, "title")).toEqual({
			column: "title",
			direction: "ascending",
		})
		expect(nextSort(undefined, "title")).toEqual({ column: "title", direction: "ascending" })
	})

	it("turns the same column round", () => {
		expect(nextSort({ column: "price", direction: "ascending" }, "price")).toEqual({
			column: "price",
			direction: "descending",
		})
	})
})

describe("sortRows", () => {
	const rows = [
		{ id: "a", price: 2 },
		{ id: "b", price: 1 },
		{ id: "c", price: 2 },
	]
	const byPrice = (left: { price: number }, right: { price: number }) => left.price - right.price

	it("keeps equal rows in the order they came, both ways", () => {
		expect(sortRows(rows, byPrice, "ascending").map((row) => row.id)).toEqual(["b", "a", "c"])
		expect(sortRows(rows, byPrice, "descending").map((row) => row.id)).toEqual(["a", "c", "b"])
	})

	it("leaves the rows alone without a comparison", () => {
		expect(sortRows(rows, undefined, "descending")).toBe(rows)
	})
})

describe("compareText", () => {
	it("orders Japanese text", () => {
		expect(["コースター", "えび", "Abc"].toSorted(compareText)).toEqual([
			"Abc",
			"えび",
			"コースター",
		])
	})
})
