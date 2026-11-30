import { describe, expect, it } from "@effect/vitest"
import type { PrintPurpose } from "../models/print-job"
import { SpoolId } from "../models/spool"
import { FilamentKey, PositiveGrams, Yen } from "../models/values"
import { ownPrints } from "./own-prints"

const usage = (grams: number, spoolPriceYen: number) => ({
	spoolId: SpoolId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b60"),
	filamentKey: FilamentKey.make("pla-white"),
	grams: PositiveGrams.make(grams),
	spoolPriceYen: Yen.make(spoolPriceYen),
	spoolNetGrams: PositiveGrams.make(1000),
})

const job = (
	purpose: PrintPurpose,
	startedAt: string,
	...filaments: ReadonlyArray<ReturnType<typeof usage>>
) => ({ purpose, startedAt: new Date(startedAt), filaments })

describe("ownPrints", () => {
	const jobs = [
		// 31 December 2026 in Japan, then 1 January 2027.
		job("personal", "2026-12-31T14:59:59Z", usage(10.25, 3000)),
		job("gift", "2026-12-31T15:00:00Z", usage(0.25, 3000), usage(0.1, 5000)),
		job("stock", "2026-06-01T00:00:00Z", usage(500, 3000)),
		job("test", "2026-06-01T00:00:00Z", usage(500, 3000)),
	]

	it("counts personal and gift prints, and rounds the total to yen once", () => {
		// 30.75 + 0.75 + 0.5 yen, where rounding each part first would give 33.
		expect(ownPrints(jobs, undefined)).toMatchObject({
			filamentCostYen: 32,
			grams: 10.6,
			printCount: 2,
		})
	})

	it("counts a year by the day the print started in Japan", () => {
		expect(ownPrints(jobs, 2026)).toMatchObject({
			filamentCostYen: 31,
			grams: 10.25,
			printCount: 1,
		})
		expect(ownPrints(jobs, 2027)).toMatchObject({
			filamentCostYen: 1,
			grams: 0.35,
			printCount: 1,
		})
	})

	it("counts nothing where there is no own print", () => {
		expect(ownPrints(jobs, 2025)).toMatchObject({ filamentCostYen: 0, grams: 0, printCount: 0 })
	})
})
