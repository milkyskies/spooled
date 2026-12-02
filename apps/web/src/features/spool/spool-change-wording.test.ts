import { describe, expect, it } from "vitest"
import { kindText, readGrams, signedGrams, weighingText } from "./spool-change-wording"

describe("signedGrams", () => {
	it("marks what the spool gained and lost", () => {
		expect(signedGrams(1000)).toBe("+1,000 g")
		expect(signedGrams(-12.34)).toBe("−12.34 g")
		expect(signedGrams(0)).toBe("0 g")
	})
})

describe("weighingText", () => {
	it("says how far the scale is from the grams shown", () => {
		expect(weighingText(987.66, 950)).toBe(
			"The spool shows 987.66 g. The scale finds 37.66 g less.",
		)
		expect(weighingText(900, 905.5)).toBe("The spool shows 900 g. The scale finds 5.5 g more.")
		expect(weighingText(900, 900)).toBe("The spool shows 900 g too.")
	})
})

describe("readGrams", () => {
	it("reads grams with a point or a comma and refuses anything else", () => {
		expect(readGrams(" 950 ")).toBe(950)
		expect(readGrams("950,5")).toBe(950.5)
		expect(readGrams("")).toBeUndefined()
		expect(readGrams("-3")).toBeUndefined()
		expect(readGrams("9.999")).toBeUndefined()
		expect(readGrams("abc")).toBeUndefined()
	})
})

describe("kindText", () => {
	it("names each kind of change", () => {
		expect(kindText("printCorrected")).toBe("Print corrected")
		expect(kindText("opening")).toBe("Grams when the list began")
	})
})
