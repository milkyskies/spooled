import { describe, expect, it } from "vitest"
import {
	changeFilter,
	changeSort,
	parsePrintsSearch,
	selectPrint,
	showMore,
} from "@/features/prints/prints-search"

describe("parsePrintsSearch", () => {
	it("keeps what the screen knows and drops the rest", () => {
		expect(
			parsePrintsSearch({ result: "failed", design: 2048, needsDetails: true, shown: 60, page: 2 }),
		).toEqual({ result: "failed", design: "2048", needsDetails: true, shown: 60 })
		expect(
			parsePrintsSearch({ result: "exploded", design: "", needsDetails: "no", shown: 5 }),
		).toEqual({})
	})
})

describe("changeFilter", () => {
	it("takes a cleared filter out of the address and starts at the top again", () => {
		expect(
			changeFilter({ result: "failed", design: "hook", shown: 90 }, { result: undefined }),
		).toEqual({ design: "hook" })
	})
})

describe("showMore", () => {
	it("adds 30 prints", () => {
		expect(showMore({})).toEqual({ shown: 60 })
		expect(showMore({ shown: 60 })).toEqual({ shown: 90 })
	})
})

describe("the table's fields", () => {
	it("reads purpose, sort, direction and the open print from the address", () => {
		expect(
			parsePrintsSearch({ purpose: "gift", sort: "grams", dir: "asc", print: "019a" }),
		).toEqual({ purpose: "gift", sort: "grams", dir: "asc", print: "019a" })
		expect(parsePrintsSearch({ purpose: "resale", sort: "colour", dir: "up", print: "" })).toEqual(
			{},
		)
	})

	it("sorts a new column its natural way and turns it round on a second click", () => {
		expect(changeSort({}, "grams")).toEqual({ sort: "grams", dir: "desc" })
		expect(changeSort({ sort: "grams", dir: "desc" }, "grams")).toEqual({
			sort: "grams",
			dir: "asc",
		})
		expect(changeSort({}, "name")).toEqual({ sort: "name", dir: "asc" })
	})

	it("drops the sort from the address when it is back to newest first", () => {
		expect(changeSort({}, "started")).toEqual({ sort: "started", dir: "asc" })
		expect(changeSort({ sort: "started", dir: "asc" }, "started")).toEqual({})
	})

	it("keeps the filters and the page when a print is opened", () => {
		expect(selectPrint({ result: "failed", shown: 60 }, "abc")).toEqual({
			result: "failed",
			shown: 60,
			print: "abc",
		})
		expect(selectPrint({ print: "abc" }, undefined)).toEqual({})
	})
})
