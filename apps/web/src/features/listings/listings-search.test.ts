import { describe, expect, it } from "vitest"
import {
	changeSearch,
	parseListingsSearch,
	searchOfSort,
	tableSortOf,
} from "@/features/listings/listings-search"

describe("parseListingsSearch", () => {
	it("keeps what it knows and drops the rest", () => {
		expect(
			parseListingsSearch({
				selected: "abc",
				shop: "minne",
				status: "live",
				sort: "price",
				order: "descending",
				extra: 1,
			}),
		).toEqual({
			selected: "abc",
			shop: "minne",
			status: "live",
			sort: "price",
			order: "descending",
		})
	})

	it("drops a status, column or order it does not know", () => {
		expect(parseListingsSearch({ status: "gone", sort: "colour", order: "sideways" })).toEqual({})
	})

	it("drops an order without a column", () => {
		expect(parseListingsSearch({ order: "descending" })).toEqual({})
	})
})

describe("changeSearch", () => {
	it("takes a field out of the address when it becomes undefined", () => {
		expect(changeSearch({ shop: "minne", status: "live" }, { shop: undefined })).toEqual({
			status: "live",
		})
	})

	it("leaves ascending out of the address", () => {
		const sorted = changeSearch({}, searchOfSort({ column: "title", direction: "ascending" }))

		expect(sorted).toEqual({ sort: "title" })
		expect(tableSortOf(sorted)).toEqual({ column: "title", direction: "ascending" })
	})
})
