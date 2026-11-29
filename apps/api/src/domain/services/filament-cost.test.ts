import { describe, expect, it } from "@effect/vitest"
import { PositiveGrams, Yen } from "../models/values"
import { filamentCostYen } from "./filament-cost"

const usage = (grams: number, spoolPriceYen: number) => ({
	grams: PositiveGrams.make(grams),
	spoolPriceYen: Yen.make(spoolPriceYen),
	spoolNetGrams: PositiveGrams.make(1000),
})

describe("filamentCostYen", () => {
	it("rounds the sum of 25.2 yen and 25.2 yen to 50 yen", () => {
		expect(filamentCostYen([usage(10.5, 2400), usage(10.5, 2400)])).toBe(50)
	})

	// The usages cost 0.015, 1.035 and 0.45 yen. Rounding each first gives 1, and so does adding them in floating point.
	it("rounds an exact total of 1.5 yen up to 2", () => {
		expect(filamentCostYen([usage(0.01, 1500), usage(0.69, 1500), usage(0.3, 1500)])).toBe(2)
	})
})
