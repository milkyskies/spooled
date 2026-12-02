import { describe, expect, it } from "vitest"
import { Bed } from "@/models/bed"
import { Filament, type FilamentTest, noRecipe } from "@/models/filament"
import { Fitted, FittedBed, FittedNozzle } from "@/models/fitted"
import { Nozzle } from "@/models/nozzle"
import { setupChecks } from "./filament-checks"

const nozzle = new Nozzle({
	key: "left-04",
	name: "Left 0.4",
	diameterMm: 0.4,
	flow: "standard",
	material: "Hardened steel",
	fits: "either",
	serial: undefined,
	notes: undefined,
	retired: false,
})

const bed = new Bed({
	key: "textured",
	name: "Textured",
	bedType: "Textured PEI Plate",
	reportedId: undefined,
	notes: undefined,
	retired: false,
})

const side = {
	reported: undefined,
	assignment: "manual",
	mismatches: [],
	contradicted: false,
	candidateKeys: [],
} as const

const fittedWith = (contradicted: boolean) =>
	new Fitted({
		leftNozzle: new FittedNozzle({ ...side, position: "left-nozzle", nozzle }),
		rightNozzle: new FittedNozzle({ ...side, position: "right-nozzle", nozzle: undefined }),
		bed: new FittedBed({ ...side, position: "bed", bed, reportedId: undefined, contradicted }),
	})

const test = (fields: Partial<FilamentTest>): FilamentTest => ({
	id: "a1",
	position: "left-nozzle",
	nozzleKey: nozzle.key,
	bedKey: bed.key,
	testedAt: new Date(0),
	passed: true,
	current: true,
	notes: undefined,
	...fields,
})

const filamentWith = (tests: ReadonlyArray<FilamentTest>, diameterMm = 0.4) =>
	new Filament({
		key: "petg",
		productLine: "petg",
		studioId: "P0000000",
		name: "PETG",
		brand: "ELEGOO",
		material: "PETG",
		colourHex: undefined,
		speckleColourHex: undefined,
		notes: undefined,
		nozzleSettings: [
			{ diameterMm, slicerPreset: "Generic PETG", nozzleTemperatureC: undefined, recipe: noRecipe },
		],
		bedSettings: [],
		limits: undefined,
		tests,
	})

const kinds = (filament: Filament, contradicted = false) =>
	setupChecks(filament, fittedWith(contradicted)).map(({ state }) => state.kind)

describe("setupChecks", () => {
	it("takes the newest current test on each fitted setup", () => {
		expect(kinds(filamentWith([test({})]))).toEqual(["passed", "unknown"])
		expect(kinds(filamentWith([test({ passed: false }), test({})]))).toEqual(["failed", "unknown"])
		expect(kinds(filamentWith([test({ passed: false, current: false }), test({})]))).toEqual([
			"passed",
			"unknown",
		])
		expect(kinds(filamentWith([test({ current: false })]))).toEqual(["outdated", "unknown"])
		expect(kinds(filamentWith([test({ bedKey: "other" })]))).toEqual(["untested", "unknown"])
	})

	it("says nothing about a contradicted build plate, and that settings are missing", () => {
		expect(kinds(filamentWith([test({})]), true)).toEqual(["unknown", "unknown"])
		expect(kinds(filamentWith([test({})], 0.6))).toEqual(["impossible", "unknown"])
	})
})
