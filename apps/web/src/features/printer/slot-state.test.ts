import { describe, expect, it } from "vitest"
import { Filament } from "@/models/filament"
import { PrinterSlot } from "@/models/printer-slot"
import type { StudioJob } from "@/models/studio-job"
import { slotPrinterState, slotTiles } from "./slot-state"

const petg = new Filament({
	key: "petg-black",
	productLine: "petg",
	studioId: "P80e8cc0",
	name: "PETG black",
	brand: "ELEGOO",
	material: "PETG",
	colourHex: "#111111",
	speckleColourHex: undefined,
	notes: undefined,
	nozzleSettings: [],
	bedSettings: [],
	limits: undefined,
	tests: [],
})

const slotReporting = (
	presetId: string | undefined,
	material: string | undefined,
	name = "ams1-2",
) =>
	new PrinterSlot({
		slot: name,
		spoolId: "spool-1",
		filamentKey: petg.key,
		reportedMaterial: material,
		reportedColourHex: undefined,
		reportedPresetId: presetId,
		checking: false,
		assignment: "manual",
		candidateSpoolIds: [],
	})

const write = (state: StudioJob["state"], spoolId: string | undefined): StudioJob => ({
	kind: "slot-set",
	state,
	presets: ["PETG black @BBL X2D 0.4 nozzle"],
	slot: "A2",
	spoolId,
	error:
		state === "failed"
			? { kind: "Busy", message: "Another Studio command is still running", retry: "safe" }
			: undefined,
})

describe("the Printer tab's tiles", () => {
	it("draws A1 to A4 and Ext, and Ext 2 only once the printer reported it", () => {
		expect(slotTiles([]).map(({ title }) => title)).toStrictEqual(["A1", "A2", "A3", "A4", "Ext"])
		expect(
			slotTiles([slotReporting(undefined, undefined, "external2")]).map(({ title, studio }) => [
				title,
				studio,
			]),
		).toContainEqual(["Ext 2", undefined])
	})
})

describe("a slot's printer state", () => {
	it("ticks the slot when the report shows the spool's filament id and material", () => {
		expect(
			slotPrinterState({
				slot: slotReporting("p80E8CC0", "petg"),
				filament: petg,
				write: undefined,
				sending: false,
			}),
		).toStrictEqual({ kind: "set" })
	})

	it("says Setting while a write runs, even before the report changes", () => {
		expect(
			slotPrinterState({
				slot: slotReporting("GFA00", "PLA"),
				filament: petg,
				write: write("pending", "spool-1"),
				sending: false,
			}),
		).toStrictEqual({ kind: "setting" })
	})

	it("shows a failed write for this spool with Retry when retrying is safe", () => {
		expect(
			slotPrinterState({
				slot: slotReporting("GFA00", "PLA"),
				filament: petg,
				write: write("failed", "spool-1"),
				sending: false,
			}),
		).toMatchObject({ kind: "failed", retry: true })
	})

	it("lets an older failure give way once the report matches", () => {
		expect(
			slotPrinterState({
				slot: slotReporting("P80e8cc0", "PETG"),
				filament: petg,
				write: write("failed", "spool-0"),
				sending: false,
			}),
		).toStrictEqual({ kind: "set" })
	})

	it("names what the printer shows when it holds another filament and no write is known", () => {
		expect(
			slotPrinterState({
				slot: slotReporting("GFA00", "PLA"),
				filament: petg,
				write: undefined,
				sending: false,
			}),
		).toStrictEqual({ kind: "differs", reported: "PLA" })
	})
})
