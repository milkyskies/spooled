import { Option } from "effect"
import { Filament, FilamentId, Material, StudioFilamentId } from "../models/filament"
import { noRecipe } from "../models/filament-recipe"
import { FilamentKey, ProductLine } from "../models/values"

export const exampleFilament = (fields: Partial<Filament> = {}) =>
	new Filament({
		id: FilamentId.make("01902d4e-7a1c-7c3f-bf2a-00000000f001"),
		key: FilamentKey.make("elegoo-petg-white"),
		productLine: ProductLine.make("elegoo-petg-white"),
		studioId: StudioFilamentId.make("P0000001"),
		name: "PETG white",
		brand: "ELEGOO",
		material: Material.make("PETG"),
		colourHex: Option.none(),
		diameterMm: 1.75,
		speckleColourHex: Option.none(),
		notes: Option.none(),
		nozzleSettings: [
			{
				diameterMm: 0.4,
				slicerPreset: "Generic PETG",
				nozzleTemperatureC: Option.some(245),
				recipe: noRecipe,
			},
		],
		bedSettings: [
			{ bedType: "Textured PEI Plate", usable: true, bedTemperatureC: Option.some(70) },
			{ bedType: "Supertack Plate", usable: false, bedTemperatureC: Option.none() },
		],
		limits: Option.none(),
		tests: [],
		createdAt: new Date(0),
		updatedAt: new Date(0),
		...fields,
	})
