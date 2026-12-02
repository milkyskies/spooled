import { describe, expect, it } from "vitest"
import { differenceText, printsText, verdictText } from "./plate-version-wording"

describe("verdictText", () => {
	it.each([
		["untested", "Not judged yet"],
		["works", "Works"],
		["works-with-changes", "Works with changes"],
		["failed", "Failed"],
	] as const)("words %s", (verdict, text) => {
		expect(verdictText(verdict)).toBe(text)
	})
})

describe("printsText", () => {
	it("says a version with no print is not printed", () => {
		expect(printsText(0)).toBe("Not printed")
		expect(printsText(1)).toBe("1 print")
		expect(printsText(3)).toBe("3 prints")
	})
})

describe("differenceText", () => {
	it("works out the difference from the two sizes", () => {
		expect(differenceText({ designedMm: 93, measuredMm: 92.9 })).toBe("−0.1 mm")
		expect(differenceText({ designedMm: 10, measuredMm: 10.25 })).toBe("+0.25 mm")
		expect(differenceText({ designedMm: 5, measuredMm: 5 })).toBe("exact")
	})
})
