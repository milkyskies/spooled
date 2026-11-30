import { describe, expect, it } from "vitest"
import { OwnPrints } from "@/models/own-prints"
import { ownPrintsSummary } from "./own-prints-summary"

describe("ownPrintsSummary", () => {
	it("gives the filament cost and the number of prints", () => {
		expect(
			ownPrintsSummary(new OwnPrints({ filamentCostYen: 1320, grams: 210.5, printCount: 3 })),
		).toBe("Own prints: ￥1,320 of filament, 3 prints")
	})

	it("names a single print in the singular", () => {
		expect(ownPrintsSummary(new OwnPrints({ filamentCostYen: 40, grams: 12, printCount: 1 }))).toBe(
			"Own prints: ￥40 of filament, 1 print",
		)
	})

	it("says so when there is no own print", () => {
		expect(ownPrintsSummary(new OwnPrints({ filamentCostYen: 0, grams: 0, printCount: 0 }))).toBe(
			"No own prints yet",
		)
	})
})
