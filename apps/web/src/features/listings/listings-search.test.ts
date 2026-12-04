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
				desc: true,
				extra: 1,
			}),
		).toEqual({
			selected: "abc",
			shop: "minne",
			status: "live",
			sort: "price",
			desc: true,
		})
	})

	it("drops a status or column it does not know", () => {
		expect(parseListingsSearch({ status: "gone", sort: "colour", desc: "yes" })).toEqual({})
	})

	it("drops a direction without a column", () => {
		expect(parseListingsSearch({ desc: true })).toEqual({})
	})
})

describe("changeSearch", () => {
	it("takes a field out of the address when it becomes undefined", () => {
		expect(changeSearch({ shop: "minne", status: "live" }, { shop: undefined })).toEqual({
			status: "live",
		})
	})

	it("leaves the usual direction out of the address", () => {
		const sorted = changeSearch({}, searchOfSort({ column: "title", direction: "asc" }))

		expect(sorted).toEqual({ sort: "title" })
		expect(tableSortOf(sorted)).toEqual({ column: "title", direction: "asc" })
	})
})
