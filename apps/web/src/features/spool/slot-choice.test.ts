import { describe, expect, it } from "vitest"
import { PrinterSlot } from "@/models/printer-slot"
import { Spool } from "@/models/spool"
import { needsAsking, slotChoice } from "./slot-choice"

const spool = (status: "open" | "empty") =>
	new Spool({
		id: "a",
		filamentKey: "jade",
		shop: "Amazon",
		purchasedOn: "2026-10-01",
		priceYen: 2000,
		netGrams: 1000,
		remainingGrams: status === "empty" ? 0 : 500,
		status,
		lastDriedOn: undefined,
	})

const slot = (spoolId: string | undefined) =>
	new PrinterSlot({
		slot: "ams1-1",
		spoolId,
		filamentKey: undefined,
		reportedMaterial: undefined,
		reportedColourHex: undefined,
		reportedPresetId: undefined,
		checking: false,
		assignment: "manual",
		candidateSpoolIds: [],
	})

describe("slotChoice", () => {
	it("knows a slot that already holds the spool", () => {
		expect(slotChoice(slot("a"), spool("open"))).toEqual({ kind: "here" })
	})

	it("knows a free slot", () => {
		expect(slotChoice(slot(undefined), spool("open"))).toEqual({ kind: "free" })
	})

	it("names the spool a slot would lose", () => {
		expect(slotChoice(slot("b"), spool("open"))).toEqual({ kind: "replaces", spoolId: "b" })
	})
})

describe("needsAsking", () => {
	it("asks before replacing another spool", () => {
		expect(needsAsking({ kind: "replaces", spoolId: "b" }, spool("open"))).toBe(true)
	})

	it("asks before an empty spool goes into a free slot", () => {
		expect(needsAsking({ kind: "free" }, spool("empty"))).toBe(true)
	})

	it("does not ask for an open spool and a free slot", () => {
		expect(needsAsking({ kind: "free" }, spool("open"))).toBe(false)
	})
})
