import { describe, expect, it } from "vitest"
import { changeFilter, parsePrintsSearch, showMore } from "@/features/prints/prints-search"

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
