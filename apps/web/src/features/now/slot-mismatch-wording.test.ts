import { describe, expect, it } from "vitest"
import { SlotMismatch } from "@/models/slot-mismatch"
import { mismatchText } from "./slot-mismatch-wording"

const mismatch = (reason: "material" | "colour", reported: string, recorded: string) =>
	new SlotMismatch({
		slot: "ams1-1",
		spoolId: "1",
		filamentName: "Jade",
		reason,
		reported,
		recorded,
	})

describe("mismatchText", () => {
	it("names both materials", () => {
		expect(mismatchText(mismatch("material", "PETG", "PLA"))).toBe(
			"Printer reads PETG, spool is PLA",
		)
	})

	it("names both colours", () => {
		expect(mismatchText(mismatch("colour", "#112233", "#aabbcc"))).toBe(
			"Printer shows #112233, spool is #aabbcc",
		)
	})
})
