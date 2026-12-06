import { describe, expect, it } from "vitest"
import { filamentChip, outsideNote, slotsUsed, slotWarning, slotWarnings } from "./slot-lines"

const enough = {
	_tag: "Enough" as const,
	slot: "ams1-2",
	filamentKey: "petg-black",
	filamentName: "PETG black",
	leftGrams: 400,
	neededGrams: 52,
}
const noSlot = {
	_tag: "NoSlot" as const,
	filamentKey: "petg-white",
	filamentName: "PETG white",
	neededGrams: 30,
}

describe("filamentChip", () => {
	it("names the slot and the filament with a tick when the spool holds enough", () => {
		expect(filamentChip(enough)).toEqual({ ready: true, text: "A2 PETG black", fix: undefined })
	})

	it("says the queue's warning and the fix for a filament in no slot", () => {
		expect(filamentChip(noSlot)).toEqual({
			ready: false,
			text: slotWarning(noSlot),
			fix: "put that spool in",
		})
	})

	it("asks to set a slot that holds no known spool", () => {
		expect(filamentChip({ _tag: "NoSpool", slot: "ams1-3", waiting: true }).fix).toBe(
			"set the slot",
		)
	})

	it("asks for a fuller spool when the slot holds too little", () => {
		const chip = filamentChip({ ...enough, _tag: "Short", leftGrams: 20 })

		expect(chip.ready).toBe(false)
		expect(chip.text).toContain("A2, PETG black: 20 g left, 52 g needed")
		expect(chip.fix).toBe("put a fuller spool in")
	})
})

describe("slotsUsed", () => {
	it("lists the slots the lines name and skips a filament in no slot", () => {
		expect([
			...slotsUsed([enough, noSlot, { _tag: "NoSpool", slot: "external", waiting: false }]),
		]).toEqual(["ams1-2", "external"])
	})
})

describe("a print started outside spooled", () => {
	const unsaved = {
		_tag: "Outside" as const,
		filaments: [],
		minutes: null,
		file: "saving" as const,
	}
	const saved = {
		_tag: "Outside" as const,
		filaments: [{ type: "PETG", colour: "#000000FF", grams: 4.63 }],
		minutes: 19,
		file: "not-from-plate" as const,
	}

	it("is a note and never a warning", () => {
		expect(slotWarnings([unsaved, saved])).toEqual([])
		expect(outsideNote([noSlot, saved])).toBe(
			"Started outside spooled, not from a plate. The file uses 4.63 g PETG (about 19 min).",
		)
	})

	it("says the grams are unknown before the file is saved", () => {
		expect(outsideNote([unsaved])).toBe("Started outside spooled, saving its file, grams unknown")
	})

	it("says when no file is kept, and when the file joined a version", () => {
		expect(outsideNote([{ ...unsaved, file: "no-file" }])).toBe(
			"Started outside spooled, no file kept, grams unknown",
		)
		expect(outsideNote([{ ...saved, file: "from-version" }])).toBe(
			"Started outside spooled, from a plate version. The file uses 4.63 g PETG (about 19 min).",
		)
	})

	it("gives no note for a print spooled knows", () => {
		expect(outsideNote([enough, noSlot])).toBeUndefined()
	})
})
