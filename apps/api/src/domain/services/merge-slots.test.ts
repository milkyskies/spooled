import { Option } from "effect"
import { describe, expect, it } from "vitest"
import { SlotName } from "../models/printer-slot"
import type { SlotLoad } from "../models/slot-load"
import { SpoolId } from "../models/spool"
import { FilamentKey } from "../models/values"
import { mergeSlots } from "./merge-slots"

const first = SpoolId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2c01")
const second = SpoolId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2c02")

const load = (spoolId: SpoolId | undefined, assignment: SlotLoad["assignment"]): SlotLoad => ({
	slot: SlotName.make("ams1-2"),
	assignment,
	spoolId: Option.fromUndefinedOr(spoolId),
	filamentKey: Option.some(FilamentKey.make("petg-black")),
	reportedMaterial: Option.none(),
	reportedColourHex: Option.none(),
})

describe("mergeSlots", () => {
	it("keeps the spool of the start when another spool is chosen during the print", () => {
		const [merged] = mergeSlots([load(first, "manual")], [load(second, "manual")])

		expect(merged?.spoolId).toEqual(Option.some(first))
	})

	it("keeps the spool of the start when the slot looks empty at the end", () => {
		const [merged] = mergeSlots([load(first, "manual")], [load(undefined, "manual")])

		expect(merged?.spoolId).toEqual(Option.some(first))
	})

	it("takes the end when the slot held no spool at the start", () => {
		const [merged] = mergeSlots([load(undefined, "manual")], [load(second, "manual")])

		expect(merged?.spoolId).toEqual(Option.some(second))
	})

	it("takes the end when the slot is waiting for an answer", () => {
		const [merged] = mergeSlots([load(first, "manual")], [load(undefined, "asked")])

		expect(merged?.assignment).toBe("asked")
	})
})
