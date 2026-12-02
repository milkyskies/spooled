import { Option } from "effect"
import { describe, expect, it } from "vitest"
import { Filament, FilamentId, Material, StudioFilamentId } from "../models/filament"
import { ListedPrinterSlot, SlotName } from "../models/printer-slot"
import { SpoolId } from "../models/spool"
import { FilamentKey, ProductLine } from "../models/values"
import { slotMismatches } from "./slot-mismatch"

const at = new Date(0)

const filament = (key: string, material: string, colourHex: string | undefined) =>
	new Filament({
		id: FilamentId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b12"),
		studioId: StudioFilamentId.make("P0000000"),
		key: FilamentKey.make(key),
		productLine: ProductLine.make(key),
		name: key,
		brand: "Elegoo",
		material: Material.make(material),
		colourHex: Option.fromUndefinedOr(colourHex),
		diameterMm: 1.75,
		nozzleSettings: [],
		speckleColourHex: Option.none(),
		notes: Option.none(),
		bedSettings: [],
		limits: Option.none(),
		tests: [],
		createdAt: at,
		updatedAt: at,
	})

const petgBlack = filament("petg-black", "PETG", "#101010")

const slot = (
	reported: { material?: string; colourHex?: string; presetId?: string },
	changes: { holdsSpool?: boolean; emptySince?: Date; reportedAt?: Date } = {},
) =>
	new ListedPrinterSlot({
		slot: SlotName.make("ams1-2"),
		spoolId:
			changes.holdsSpool === false
				? Option.none()
				: Option.some(SpoolId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2c01")),
		filamentKey: changes.holdsSpool === false ? Option.none() : Option.some(petgBlack.key),
		reportedMaterial: Option.fromUndefinedOr(reported.material),
		reportedColourHex: Option.fromUndefinedOr(reported.colourHex),
		reportedPresetId: Option.fromUndefinedOr(reported.presetId),
		reportedAt: Option.some(changes.reportedAt ?? at),
		emptySince: Option.fromUndefinedOr(changes.emptySince),
		assignment: "manual",
		candidateSpoolIds: [],
		createdAt: at,
		updatedAt: at,
	})

describe("slotMismatches", () => {
	it("says nothing when material and colour agree", () => {
		expect(slotMismatches([slot({ material: "PETG", colourHex: "#111111" })], [petgBlack])).toEqual(
			[],
		)
	})

	it("names a different material", () => {
		const [found] = slotMismatches([slot({ material: "PLA", colourHex: "#101010" })], [petgBlack])

		expect(found).toMatchObject({ reason: "material", reported: "PLA", recorded: "PETG" })
	})

	it("reads a support filament by its preset", () => {
		const [found] = slotMismatches(
			[slot({ material: "PLA", presetId: "GFS00" })],
			[filament("petg-black", "PETG", undefined)],
		)

		expect(found).toMatchObject({ reason: "material", recorded: "PETG" })
	})

	it("names a colour that is clearly another when the materials agree", () => {
		const [found] = slotMismatches([slot({ material: "PETG", colourHex: "#ff0000" })], [petgBlack])

		expect(found).toMatchObject({ reason: "colour", reported: "#ff0000", recorded: "#101010" })
	})

	it("lets a shade off pass", () => {
		expect(slotMismatches([slot({ material: "PETG", colourHex: "#2a2a2a" })], [petgBlack])).toEqual(
			[],
		)
	})

	it("lets a filament recorded as other stand in for any material", () => {
		expect(
			slotMismatches([slot({ material: "PLA" })], [filament("petg-black", "OTHER", undefined)]),
		).toEqual([])
	})

	it("compares nothing for a slot with no spool, no report, or an empty look", () => {
		expect(slotMismatches([slot({ material: "PLA" }, { holdsSpool: false })], [petgBlack])).toEqual(
			[],
		)
		expect(slotMismatches([slot({}, {})], [petgBlack])).toEqual([])
		expect(slotMismatches([slot({ material: "PLA" }, { emptySince: at })], [petgBlack])).toEqual([])
	})
})
