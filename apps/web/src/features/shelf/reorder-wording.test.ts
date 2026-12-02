import { describe, expect, it } from "vitest"
import { ReorderRow } from "@/models/reorder"
import { needsAttention, rowLines, rowsToShow } from "./reorder-wording"

const row = (changes: Partial<ConstructorParameters<typeof ReorderRow>[0]>) =>
	new ReorderRow({
		filamentKey: "pla-white",
		filamentName: "PLA White",
		stockGrams: 400,
		gramsPerDay: 20,
		daysLeft: 20,
		reorderBy: undefined,
		queueNeedGrams: 0,
		queueShortGrams: 0,
		state: "ok",
		...changes,
	})

describe("rowsToShow", () => {
	it("keeps low, out soon and queue-short rows and drops the rest", () => {
		const rows = [
			row({ filamentKey: "a", state: "ok" }),
			row({ filamentKey: "b", state: "low" }),
			row({ filamentKey: "c", state: "outSoon" }),
			row({ filamentKey: "d", state: "ok", queueShortGrams: 50 }),
			row({ filamentKey: "e", state: "noForecast" }),
		]

		expect(rowsToShow(rows).map((shown) => shown.filamentKey)).toEqual(["b", "c", "d"])
		expect(rows.map(needsAttention)).toEqual([false, true, true, true, false])
	})
})

describe("rowLines", () => {
	it("says the grams left, the days of use, the order date and the queue shortfall", () => {
		const lines = rowLines(
			row({ stockGrams: 120.4, daysLeft: 6.2, reorderBy: "2026-12-10", queueShortGrams: 80 }),
		)

		expect(lines).toEqual([
			"120 g left",
			"About 6 days of use",
			"Order by 10 Dec",
			"The queue needs 80 g more than is left",
		])
	})

	it("says less than a day when under one day is left", () => {
		expect(rowLines(row({ daysLeft: 0.4 }))).toContain("Less than a day of use")
	})
})
