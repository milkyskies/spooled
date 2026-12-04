import { describe, expect, it } from "vitest"
import { Filament } from "@/models/filament"
import { PrinterSlot } from "@/models/printer-slot"
import { Spool } from "@/models/spool"
import { filterShelf, groupShelf, shelfSpoolOf } from "./shelf-groups"

const filament = (key: string, name: string, material: Filament["material"]) =>
	new Filament({
		key,
		productLine: key,
		studioId: "P0000000",
		name,
		brand: "Bambu",
		material,
		colourHex: "#ffffff",
		speckleColourHex: undefined,
		notes: undefined,
		nozzleSettings: [],
		bedSettings: [],
		limits: undefined,
		tests: [],
	})

const spool = (
	id: string,
	filamentKey: string,
	remainingGrams: number,
	status: Spool["status"] = "open",
) =>
	new Spool({
		id,
		filamentKey,
		shop: "Shop",
		purchasedOn: "2026-01-01",
		priceYen: 2000,
		netGrams: 1000,
		remainingGrams,
		status,
		lastDriedOn: undefined,
	})

const slot = (name: string, spoolId: string | undefined) =>
	new PrinterSlot({
		slot: name,
		spoolId,
		filamentKey: undefined,
		reportedMaterial: undefined,
		reportedColourHex: undefined,
		reportedPresetId: undefined,
		checking: false,
		assignment: "manual",
		candidateSpoolIds: [],
	})

describe("groupShelf", () => {
	const filaments = [
		filament("jade", "Jade", "PLA"),
		filament("oak", "Oak", "PETG"),
		filament("ash", "Ash", "PLA"),
	]

	it("groups spools that are not empty by material, PLA first, with grams summed", () => {
		const groups = groupShelf(
			[
				spool("1", "oak", 500),
				spool("2", "jade", 300),
				spool("3", "ash", 200),
				spool("4", "jade", 0, "empty"),
			],
			filaments,
			[],
		)

		expect(
			groups.map((group) => [
				group.material,
				group.grams,
				group.spools.map((item) => item.spool.id),
			]),
		).toEqual([
			["PLA", 500, ["3", "2"]],
			["PETG", 500, ["1"]],
		])
	})

	it("puts other materials alphabetically after the usual ones, before other and unknown", () => {
		const materials = ["OTHER", "PC", "TPU", "ASA", "PLA", "PA-CF"]

		const groups = groupShelf(
			[...materials, "gone"].map((key) => spool(key, key, 100)),
			materials.map((material) => filament(material, material, material)),
			[],
		)

		expect(groups.map((group) => group.material)).toEqual([
			"PLA",
			"TPU",
			"ASA",
			"PA-CF",
			"PC",
			"OTHER",
			"UNKNOWN",
		])
	})

	it("names the slot that holds a spool", () => {
		const [group] = groupShelf([spool("1", "jade", 300)], filaments, [
			slot("ams1-2", "1"),
			slot("ams1-3", undefined),
		])

		expect(group?.spools[0]?.slot).toBe("ams1-2")
	})

	it("keeps a spool whose filament is missing under unknown", () => {
		const [group] = groupShelf([spool("1", "gone", 300)], filaments, [])

		expect(group?.material).toBe("UNKNOWN")
	})
})

describe("groupShelf with empty spools", () => {
	it("leaves empty spools out unless asked", () => {
		const filaments = [filament("pla-white", "White", "PLA")]
		const spools = [spool("a", "pla-white", 0, "empty"), spool("b", "pla-white", 300)]

		expect(groupShelf(spools, filaments, [])[0]?.spools).toHaveLength(1)
		expect(groupShelf(spools, filaments, [], true)[0]?.spools).toHaveLength(2)
	})
})

describe("filterShelf", () => {
	const filaments = [filament("jade", "Jade", "PLA"), filament("oak", "Oak", "PETG")]
	const groups = groupShelf(
		[spool("1", "oak", 500), spool("2", "jade", 300), spool("3", "jade", 200)],
		filaments,
		[slot("ams1-1", "3"), slot("external", "1")],
	)
	const ids = (filter: Parameters<typeof filterShelf>[1]) =>
		filterShelf(groups, filter).map((item) => item.spool.id)

	it("keeps every spool in shelf order with no filter on", () => {
		expect(ids({ material: undefined, inSlot: false })).toEqual(["2", "3", "1"])
	})

	it("keeps one material", () => {
		expect(ids({ material: "PETG", inSlot: false })).toEqual(["1"])
	})

	it("keeps the spools in a slot", () => {
		expect(ids({ material: undefined, inSlot: true })).toEqual(["3", "1"])
		expect(ids({ material: "PLA", inSlot: true })).toEqual(["3"])
	})
})

describe("shelfSpoolOf", () => {
	it("finds the filament and the slot of one spool", () => {
		const item = shelfSpoolOf(
			spool("1", "jade", 300),
			[filament("jade", "Jade", "PLA")],
			[slot("ams2-4", "1")],
		)

		expect(item.filament?.name).toBe("Jade")
		expect(item.slot).toBe("ams2-4")
	})
})
