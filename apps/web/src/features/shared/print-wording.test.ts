import { describe, expect, it } from "vitest"
import { nameOfPart, printMinutesText } from "@/features/shared/print-wording"

describe("printMinutesText", () => {
	it("reads 0 as under 1 minute, and unknown as a dash", () => {
		expect(printMinutesText(0)).toBe("under 1 minute")
		expect(printMinutesText(undefined)).toBe("—")
		expect(printMinutesText(81)).toBe("1 h 21 m")
	})
})

describe("nameOfPart", () => {
	it("falls back to the key of a part that is not listed", () => {
		expect(nameOfPart([], "gone")).toBe("gone")
		expect(nameOfPart([], undefined)).toBeUndefined()
	})
})
