import { describe, expect, it } from "vitest"
import { slotWarning } from "@/features/shared/slot-lines"
import { slotDisplayName } from "./printer-slot"

describe("a slot's name on screen", () => {
	it("names slots as the printer's screen and Studio do", () => {
		expect(
			["ams1-2", "ams2-4", "external", "external2", "amsht1-1"].map(slotDisplayName),
		).toStrictEqual(["A2", "B4", "Ext", "Ext 2", "AMS HT 1"])
	})

	it("says A2, not ams1-2, when filament may run out", () => {
		expect(
			slotWarning({
				_tag: "Short",
				filamentKey: "pla-white",
				filamentName: "PLA matte white",
				neededGrams: 140,
				slot: "ams1-2",
				leftGrams: 96,
			}),
		).toBe("A2, PLA matte white: 96 g left, 140 g needed")
	})
})
