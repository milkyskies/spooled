import { describe, expect, it } from "vitest"
import { answerProblem, effectLines } from "@/features/shelf/spool-purchase-wording"

describe("effectLines", () => {
	it("names the prints, the cash total and a closed year", () => {
		const lines = effectLines({
			printCount: 14,
			costChangeYen: 1000,
			cashOutChangeYen: 1000,
			years: [{ year: 2025, spoolPurchasesChangeYen: 1000, closed: true }],
		})

		expect(lines[0]).toContain("14 prints use this spool")
		expect(lines[0]).toContain("up ")
		expect(lines).toContainEqual(expect.stringContaining("The 2025 report was closed and changes"))
	})

	it("says so when no print used the spool", () => {
		const lines = effectLines({ printCount: 0, costChangeYen: 0, cashOutChangeYen: 0, years: [] })

		expect(lines[0]).toBe("No recorded print used this spool, so no print cost changes.")
	})
})

describe("answerProblem", () => {
	it("shows the current figures when the spool changed meanwhile", () => {
		const problem = answerProblem({
			kind: "changed",
			current: { shop: "Amazon", purchasedOn: "2026-01-02", priceYen: 2400, netGrams: 1000 },
		})

		expect(problem).toContain("Amazon")
		expect(problem).toContain("1000 g")
	})
})
