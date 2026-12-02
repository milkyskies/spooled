import { describe, expect, it } from "@effect/vitest"
import type { PrintJobFilament } from "../models/print-job"
import { SpoolId } from "../models/spool"
import type { PurchaseFacts } from "../models/spool-purchase"
import { CalendarDate, FilamentKey, Name, PositiveGrams, Yen } from "../models/values"
import { purchaseEffect } from "./purchase-effect"

const spoolId = SpoolId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b11")
const otherSpoolId = SpoolId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b12")

const facts = (priceYen: number, purchasedOn = "2026-03-10", netGrams = 1000): PurchaseFacts => ({
	shop: Name.make("Amazon"),
	purchasedOn: CalendarDate.make(purchasedOn),
	priceYen: Yen.make(priceYen),
	netGrams: PositiveGrams.make(netGrams),
})

const filament = (
	id: typeof spoolId,
	grams: number,
	priceYen: number,
	netGrams = 1000,
): PrintJobFilament => ({
	spoolId: id,
	filamentKey: FilamentKey.make("elegoo-rapid-petg-white"),
	grams: PositiveGrams.make(grams),
	spoolPriceYen: Yen.make(priceYen),
	spoolNetGrams: PositiveGrams.make(netGrams),
})

const today = CalendarDate.make("2026-12-02")

describe("purchaseEffect", () => {
	it("raises the cost of each print by its grams times the price difference per gram", () => {
		const effect = purchaseEffect({
			spoolId,
			before: facts(1980),
			after: facts(2980),
			jobs: [[filament(spoolId, 100, 1980)], [filament(spoolId, 250, 1980)]],
			today,
		})

		expect(effect.printCount).toBe(2)
		expect(effect.costChangeYen).toBe(100 + 250)
		expect(effect.cashOutChangeYen).toBe(1000)
	})

	it("rounds each print to a whole yen as the print shows it", () => {
		const effect = purchaseEffect({
			spoolId,
			before: facts(1000),
			after: facts(1001),
			jobs: [[filament(spoolId, 400, 1000)], [filament(spoolId, 400, 1000)]],
			today,
		})

		// 400 g costs 400 yen before and 400.4 yen after, which rounds to 400 on each print.
		expect(effect.costChangeYen).toBe(0)
	})

	it("counts only the spool that is corrected in a print that used two", () => {
		const effect = purchaseEffect({
			spoolId,
			before: facts(2000),
			after: facts(1000),
			jobs: [[filament(spoolId, 100, 2000), filament(otherSpoolId, 100, 2000)]],
			today,
		})

		expect(effect.printCount).toBe(1)
		expect(effect.costChangeYen).toBe(-100)
	})

	it("follows a change of net grams through the price per gram", () => {
		const effect = purchaseEffect({
			spoolId,
			before: facts(2000, "2026-03-10", 1000),
			after: facts(2000, "2026-03-10", 500),
			jobs: [[filament(spoolId, 100, 2000, 1000)]],
			today,
		})

		expect(effect.costChangeYen).toBe(200)
	})

	it("reports a closed year whose purchases change", () => {
		const effect = purchaseEffect({
			spoolId,
			before: facts(1980, "2025-12-30"),
			after: facts(2980, "2025-12-30"),
			jobs: [],
			today,
		})

		expect(effect.years).toEqual([{ year: 2025, spoolPurchasesChangeYen: 1000, closed: true }])
	})

	it("reports both years when the purchase date moves across a year", () => {
		const effect = purchaseEffect({
			spoolId,
			before: facts(1980, "2025-12-30"),
			after: facts(1980, "2026-01-02"),
			jobs: [],
			today,
		})

		expect(effect.years).toEqual([
			{ year: 2025, spoolPurchasesChangeYen: -1980, closed: true },
			{ year: 2026, spoolPurchasesChangeYen: 1980, closed: false },
		])
	})

	it("reports no year when only the shop changes", () => {
		const effect = purchaseEffect({
			spoolId,
			before: facts(1980),
			after: { ...facts(1980), shop: Name.make("Rakuten") },
			jobs: [],
			today,
		})

		expect(effect.years).toEqual([])
		expect(effect.costChangeYen).toBe(0)
	})
})
