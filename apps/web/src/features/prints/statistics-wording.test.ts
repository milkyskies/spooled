import { describe, expect, test } from "vitest"
import { gapText, runsText } from "@/features/prints/statistics-wording"
import { RunTotals } from "@/models/print-statistics"

const totals = (changes: Partial<ConstructorParameters<typeof RunTotals>[0]> = {}) =>
	new RunTotals({
		runs: 4,
		completed: 3,
		failed: 1,
		cancelled: 0,
		successRatePercent: 75,
		minutes: 90,
		grams: 40,
		runsWithoutMinutes: 0,
		runsWithoutGrams: 0,
		...changes,
	})

describe("statistics wording", () => {
	test("cancelled runs appear only when there are some", () => {
		expect(runsText(totals())).toBe("4 runs: 3 done, 1 failed")
		expect(runsText(totals({ runs: 5, cancelled: 1 }))).toBe(
			"5 runs: 3 done, 1 failed, 1 cancelled",
		)
	})

	test("gaps say the totals are lower bounds", () => {
		expect(gapText(totals())).toBeUndefined()
		expect(gapText(totals({ runsWithoutGrams: 2 }))).toBe(
			"2 without grams, so grams are at least this",
		)
	})
})
