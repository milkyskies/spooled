import { describe, expect, it } from "vitest"
import {
	changeSearch,
	parseProductsSearch,
	searchOfSort,
} from "@/features/products/products-search"

describe("parseProductsSearch", () => {
	it("keeps what it knows and drops the rest", () => {
		expect(
			parseProductsSearch({
				product: "abc",
				status: "retired",
				shop: "creema",
				find: "hex",
				sort: "stock",
				desc: true,
				extra: 1,
			}),
		).toEqual({
			product: "abc",
			status: "retired",
			shop: "creema",
			find: "hex",
			sort: "stock",
			desc: true,
		})
	})

	it("drops a shop, status or column it does not know", () => {
		expect(parseProductsSearch({ status: "gone", shop: "amazon", sort: "colour" })).toEqual({})
	})
})

describe("changeSearch", () => {
	it("removes a field changed to undefined and an empty search", () => {
		expect(changeSearch({ product: "a", find: "hex" }, { product: undefined, find: "" })).toEqual(
			{},
		)
	})
})

describe("searchOfSort", () => {
	it("writes desc only for a descending sort", () => {
		expect(searchOfSort({ column: "cost", direction: "asc" })).toEqual({
			sort: "cost",
			desc: undefined,
		})
		expect(searchOfSort({ column: "cost", direction: "desc" })).toEqual({
			sort: "cost",
			desc: true,
		})
	})
})
