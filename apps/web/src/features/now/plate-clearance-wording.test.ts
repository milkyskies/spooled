import { describe, expect, it } from "vitest"
import type { PlateClearance } from "@/models/plate-clearance"
import { plateLine } from "./plate-clearance-wording"

const clearance = (overrides: Partial<PlateClearance>): PlateClearance => ({
	state: "not_cleared",
	clearedBy: undefined,
	changedAt: new Date("2026-12-03T05:10:00Z"),
	...overrides,
})

describe("the plate line on the printer card", () => {
	it("offers Plate cleared after a print ends, with a warning after a failed one", () => {
		expect(plateLine(clearance({}), "finished")).toStrictEqual({
			text: "Plate not cleared",
			action: "clear",
			warning: undefined,
		})
		expect(plateLine(clearance({}), "failed")?.warning).toBe("Remove all plastic from the plate")
	})

	it("offers Not cleared to undo a tap", () => {
		expect(plateLine(clearance({ state: "cleared" }), "idle")?.action).toBe("undo")
	})

	it("asks when spooled did not see the last print end", () => {
		expect(plateLine(clearance({ state: "unknown" }), "idle")?.text).toBe(
			"The last print ended while spooled was away. Is the plate clear?",
		)
	})

	it("is hidden while a print runs", () => {
		expect(plateLine(clearance({}), "printing")).toBeUndefined()
		expect(plateLine(clearance({ state: "in_use" }), "idle")).toBeUndefined()
	})
})
