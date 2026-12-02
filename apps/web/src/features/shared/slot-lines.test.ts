import { describe, expect, it } from "vitest"
import { slotWarnings } from "@/features/shared/slot-lines"
import type { SlotLine } from "@/models/slot-line"

const filament = { filamentKey: "petg-black", filamentName: "Black PETG", neededGrams: 32 }

describe("slotWarnings", () => {
	it("names the slot, the filament and both amounts for a short slot", () => {
		const lines: ReadonlyArray<SlotLine> = [
			{ _tag: "Short", slot: "ams1-2", leftGrams: 18, ...filament },
		]

		expect(slotWarnings(lines)).toEqual(["ams1-2, Black PETG: 18 g left, 32 g needed"])
	})

	it("says nothing for a slot with enough", () => {
		const lines: ReadonlyArray<SlotLine> = [
			{ _tag: "Enough", slot: "ams1-2", leftGrams: 400, ...filament },
		]

		expect(slotWarnings(lines)).toEqual([])
	})

	it("warns about a filament no slot holds, a slot without a spool and an unread plate", () => {
		const lines: ReadonlyArray<SlotLine> = [
			{ _tag: "NoSlot", ...filament },
			{ _tag: "NoSpool", slot: "ams1-3", waiting: true },
			{ _tag: "Unknown", reason: "Not checked: the plate lists no filament grams" },
		]

		expect(slotWarnings(lines)).toEqual([
			"Black PETG: no slot holds it, 32 g needed",
			"ams1-3 waits for someone to say which spool it holds",
			"Not checked: the plate lists no filament grams",
		])
	})
})
