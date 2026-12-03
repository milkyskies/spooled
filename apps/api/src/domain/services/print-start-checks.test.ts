import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { SlotName } from "../models/printer-slot"
import { type ExpectedFilament, mappingMismatches, studioSlotLabel } from "./print-start-checks"

const white: ExpectedFilament = {
	name: "White PETG",
	material: "PETG",
	colourHex: Option.some("#FFFFFF"),
	slot: SlotName.make("ams1-2"),
}

const black: ExpectedFilament = {
	name: "Black TPU",
	material: "TPU",
	colourHex: Option.some("#000000"),
	slot: SlotName.make("external"),
}

const row = (filament: string, colourHex: string | undefined, slot: string) => ({
	filament,
	colourHex: Option.fromUndefinedOr(colourHex),
	slot,
})

describe("comparing Studio's slots with spooled's", () => {
	it("writes a slot as Studio's dialog shows it", () => {
		expect(studioSlotLabel(SlotName.make("ams1-2"))).toBe("A2")
		expect(studioSlotLabel(SlotName.make("ams2-4"))).toBe("B4")
		expect(studioSlotLabel(SlotName.make("external2"))).toBe("Ext")
	})

	it("agrees when each filament comes from the slot spooled expects", () => {
		expect(
			mappingMismatches(
				[white, black],
				[row("Bambu PETG HF", "#ffffff", "A2"), row("Generic TPU", "#000000", "Ext")],
			),
		).toStrictEqual([])
	})

	it("names a filament fed from another slot, an unknown filament and a missing one", () => {
		expect(
			mappingMismatches(
				[white, black],
				[row("Bambu PETG HF", "#FFFFFF", "A4"), row("Bambu PLA Basic", "#FF0000", "B1")],
			),
		).toStrictEqual([
			"White PETG comes from A4 in Studio, but spooled expects A2",
			"Studio feeds Bambu PLA Basic (#FF0000) from B1, and spooled expects no such filament on this plate",
			"Black TPU is missing from Studio's slots",
		])
	})

	it("tells two colours of one material apart, and allows for a colour read from the screen", () => {
		expect(mappingMismatches([white], [row("PETG", "#000000", "A2")])).toHaveLength(2)
		expect(mappingMismatches([white], [row("PETG", "#F4F4F2", "A2")])).toStrictEqual([])
	})

	it("names a filament Studio could not map", () => {
		expect(mappingMismatches([white], [row("PETG", "#FFFFFF", "-")])).toStrictEqual([
			"Studio could not give White PETG a slot, and spooled expects A2",
		])
	})
})
