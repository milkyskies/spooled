import { describe, expect, it } from "@effect/vitest"
import { Option, Schema } from "effect"
import { FilamentId } from "../models/filament"
import { FilamentRecipe, noRecipe } from "../models/filament-recipe"
import { exampleFilament } from "./example-filament"
import { studioFilamentsOf, studioIdOf, studioNameOf } from "./studio-filament"

describe("Studio identifier", () => {
	it("is a P and the first seven hexadecimal digits of the md5 of the filament's id", () => {
		const id = FilamentId.make("01902d4e-7a1c-7c3f-bf2a-00000000f001")

		expect(studioIdOf(id)).toMatch(/^P[0-9a-f]{7}$/u)
		expect(studioIdOf(id)).toBe(studioIdOf(id))
		expect(studioIdOf(FilamentId.make("01902d4e-7a1c-7c3f-bf2a-00000000f002"))).not.toBe(
			studioIdOf(id),
		)
	})
})

describe("Studio name", () => {
	it("puts the printer part of the base preset after the filament's name", () => {
		expect(studioNameOf("PETG black", "Generic PETG @BBL X2D 0.4 nozzle")).toBe(
			"PETG black @BBL X2D 0.4 nozzle",
		)
		expect(studioNameOf("PETG black", "Generic PETG")).toBe("PETG black @Generic PETG")
	})
})

describe("Studio filaments", () => {
	const recipe = Schema.decodeUnknownSync(FilamentRecipe)({
		flowRatio: 0.95,
		fanMaxSpeedPercent: 40,
		retractionLengthMm: 0.8,
	})

	const filament = exampleFilament({
		nozzleSettings: [
			{
				diameterMm: 0.4,
				slicerPreset: "Generic PETG @BBL X2D 0.4 nozzle",
				nozzleTemperatureC: Option.some(250),
				recipe,
			},
			{
				diameterMm: 0.6,
				slicerPreset: "Generic PETG @BBL X2D 0.6 nozzle",
				nozzleTemperatureC: Option.none(),
				recipe: noRecipe,
			},
		],
		bedSettings: [
			{ bedType: "Textured PEI Plate", usable: true, bedTemperatureC: Option.some(70) },
			{ bedType: "High Temp Plate", usable: false, bedTemperatureC: Option.some(80) },
			{ bedType: "Supertack Plate", usable: true, bedTemperatureC: Option.some(60) },
			{ bedType: "Engineering Plate", usable: true, bedTemperatureC: Option.none() },
		],
	})

	it("gives one per nozzle size, sharing the filament's identifier", () => {
		const [small, large] = studioFilamentsOf(filament)

		expect(small).toMatchObject({
			filamentKey: filament.key,
			studioId: filament.studioId,
			name: "PETG white @BBL X2D 0.4 nozzle",
			basePreset: "Generic PETG @BBL X2D 0.4 nozzle",
			diameterMm: 0.4,
		})
		expect(large?.name).toBe("PETG white @BBL X2D 0.6 nozzle")
	})

	it("lists every value spooled sets under Studio's names, the first layer included", () => {
		const [small, large] = studioFilamentsOf(filament)

		expect(small?.settings).toEqual({
			nozzle_temperature: 250,
			nozzle_temperature_initial_layer: 250,
			textured_plate_temp: 70,
			textured_plate_temp_initial_layer: 70,
			filament_flow_ratio: 0.95,
			fan_max_speed: 40,
			filament_retraction_length: 0.8,
		})
		expect(large?.settings).toEqual({
			textured_plate_temp: 70,
			textured_plate_temp_initial_layer: 70,
		})
	})

	it("refuses a recipe value outside its range and names the range", () => {
		const decode = Schema.decodeUnknownOption(FilamentRecipe)

		expect(Option.isNone(decode({ flowRatio: 1.6 }))).toBe(true)
		expect(Option.isNone(decode({ fanMinSpeedPercent: 60, fanMaxSpeedPercent: 40 }))).toBe(true)
		expect(() => Schema.decodeUnknownSync(FilamentRecipe)({ flowRatio: 2 })).toThrow(/1\.5/u)
	})
})
