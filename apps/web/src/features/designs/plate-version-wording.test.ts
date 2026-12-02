import { describe, expect, it } from "vitest"
import { differenceText } from "./plate-version-wording"

describe("differenceText", () => {
	it("works out the difference from the two sizes", () => {
		expect(differenceText({ designedMm: 93, measuredMm: 92.9 })).toBe("−0.1 mm")
		expect(differenceText({ designedMm: 10, measuredMm: 10.25 })).toBe("+0.25 mm")
		expect(differenceText({ designedMm: 5, measuredMm: 5 })).toBe("exact")
	})
})
