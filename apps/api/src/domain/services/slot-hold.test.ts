import { Option } from "effect"
import { describe, expect, it } from "vitest"
import { PrinterSlot, SlotName } from "../models/printer-slot"
import { SpoolId } from "../models/spool"
import { holdMs, holdStep, silenceMs, touchMs } from "./slot-hold"

const start = new Date("2026-12-01T10:00:00Z")
const at = (ms: number) => new Date(start.getTime() + ms)

const slot = (emptySinceMs: number | undefined, updatedMs: number) =>
	new PrinterSlot({
		slot: SlotName.make("ams1-2"),
		spoolId: Option.some(SpoolId.make("11111111-1111-4111-8111-111111111111")),
		reportedMaterial: Option.some("PETG"),
		reportedColourHex: Option.none(),
		reportedPresetId: Option.none(),
		reportedAt: Option.some(start),
		emptySince: Option.fromUndefinedOr(emptySinceMs).pipe(Option.map(at)),
		assignment: "manual",
		candidateSpoolIds: [],
		createdAt: start,
		updatedAt: at(updatedMs),
	})

describe("holdStep", () => {
	it("begins the wait at the first empty report", () => {
		expect(holdStep(slot(undefined, 0), at(1000))._tag).toBe("Begin")
	})

	it("keeps the spool through the wait and writes the slot now and then", () => {
		expect(holdStep(slot(0, 1000), at(2000))._tag).toBe("Keep")
		expect(holdStep(slot(0, 1000), at(1000 + touchMs))._tag).toBe("Touch")
	})

	it("releases the spool once the wait is over and the printer kept reporting", () => {
		expect(holdStep(slot(0, holdMs - 1000), at(holdMs))._tag).toBe("Release")
	})

	it("starts the wait again at a silence, even when the wait would be over", () => {
		expect(holdStep(slot(0, 1000), at(1000 + silenceMs + 1))._tag).toBe("Begin")
		expect(holdStep(slot(0, 1000), at(holdMs + 5000))._tag).toBe("Begin")
	})
})
