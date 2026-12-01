import { describe, expect, it } from "vitest"
import {
	formatAge,
	formatClock,
	formatGrams,
	formatMinutes,
	japanClock,
	japanDay,
	todayIso,
} from "./format"

describe("formatMinutes", () => {
	it("writes minutes alone under an hour", () => {
		expect(formatMinutes(46)).toBe("46 m")
	})

	it("pads the minutes after the hours", () => {
		expect(formatMinutes(382)).toBe("6 h 22 m")
	})
})

describe("formatClock", () => {
	const now = new Date(2026, 10, 30, 9, 0)

	it("shows only the time today", () => {
		expect(formatClock(new Date(2026, 10, 30, 15, 39), now)).toBe("15:39")
	})

	it("adds the weekday on another day", () => {
		expect(formatClock(new Date(2026, 11, 1, 4, 5), now)).toBe("Tue 04:05")
	})
})

describe("formatAge", () => {
	it("counts seconds under a minute", () => {
		expect(formatAge(new Date(2026, 10, 30, 8, 59, 48), new Date(2026, 10, 30, 9, 0))).toBe(
			"12 s ago",
		)
	})
})

describe("todayIso", () => {
	it("writes the local calendar date", () => {
		expect(todayIso(new Date(2026, 10, 30, 0, 17))).toBe("2026-11-30")
	})
})

describe("japanDay and japanClock", () => {
	it("read a moment as it stands in Japan", () => {
		const moment = new Date("2026-11-30T15:05:00Z")

		expect(japanDay(moment)).toBe("2026-12-01")
		expect(japanClock(moment)).toBe("00:05")
	})
})

describe("formatGrams", () => {
	it("hides the error of adding decimal grams", () => {
		expect(formatGrams(0.1 + 0.2)).toBe("0.3 g")
	})
})
