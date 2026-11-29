import { describe, expect, it } from "@effect/vitest"
import { CalendarDate, Yen } from "../models/values"
import { depreciationInYear } from "./depreciation"

const yearly = (spentOn: string, amountYen: number, depreciationYears: number, years: number[]) =>
	years.map((year) =>
		depreciationInYear(
			{ spentOn: CalendarDate.make(spentOn), amountYen: Yen.make(amountYen), depreciationYears },
			year,
		),
	)

describe("depreciationInYear", () => {
	it("counts the months from the month of purchase in the first and last years", () => {
		expect(
			yearly("2026-11-30", 120_000, 4, [2025, 2026, 2027, 2028, 2029, 2030, 2031]),
		).toStrictEqual([0, 5000, 30_000, 30_000, 30_000, 25_000, 0])
	})

	it("adds up to exactly the price when the months do not divide it", () => {
		expect(yearly("2026-11-01", 100_000, 3, [2026, 2027, 2028, 2029])).toStrictEqual([
			5556, 33_333, 33_333, 27_778,
		])
	})
})
