import { describe, expect, it } from "vitest"
import type { HeaterSample } from "@/models/printer-history"
import { linePath, valueRange } from "./chart-paths"

const frame = {
	from: new Date("2026-12-02T10:00:00Z"),
	to: new Date("2026-12-02T11:00:00Z"),
	lowest: 0,
	highest: 100,
	width: 600,
	height: 100,
}

const sample = (minute: number, nozzle: number | undefined): HeaterSample => ({
	at: new Date(Date.UTC(2026, 11, 2, 10, minute)),
	nozzle,
	nozzleTarget: undefined,
	bed: undefined,
	bedTarget: undefined,
	chamber: undefined,
})

describe("a chart line", () => {
	it("places the samples by time and value", () => {
		expect(linePath([sample(0, 0), sample(30, 100)], (s) => s.nozzle, frame, 60)).toBe(
			"M0 100L300 0",
		)
	})

	it("breaks at a gap longer than the bucket instead of drawing across it", () => {
		const path = linePath([sample(0, 50), sample(1, 50), sample(30, 50)], (s) => s.nozzle, frame, 5)

		expect(path.match(/M/gu)).toHaveLength(2)
	})

	it("breaks at a sample without a value", () => {
		const path = linePath(
			[sample(0, 50), sample(1, undefined), sample(2, 50)],
			(s) => s.nozzle,
			frame,
			5,
		)

		expect(path.match(/M/gu)).toHaveLength(2)
	})
})

describe("the range of a chart", () => {
	it("rounds out to tens", () => {
		expect(valueRange([sample(0, 24.4), sample(1, 211)])).toEqual({ lowest: 20, highest: 220 })
	})

	it("has a range even when nothing was sampled", () => {
		expect(valueRange([])).toEqual({ lowest: 0, highest: 100 })
	})
})
