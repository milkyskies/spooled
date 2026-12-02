import { Effect, Schema } from "effect"
import { BedType } from "./bed"
import { FilamentRecipe } from "./filament-recipe"
import { NozzleDiameterMm } from "./nozzle"
import { Name } from "./values"

export const SlicerPreset = Name.annotate({
	description:
		"The Bambu Studio filament preset name for this nozzle diameter, such as Generic PETG @BBL X2D 0.4 nozzle.",
})

// The database checks on the temperature columns are built from these ranges.
export const nozzleTemperatureRangeC = { minimum: 150, maximum: 350 }

export const bedTemperatureRangeC = { minimum: 20, maximum: 120 }

export const NozzleTemperatureC = Schema.Int.check(
	Schema.isBetween(nozzleTemperatureRangeC),
).annotate({
	description:
		"The nozzle temperature in °C for every layer, the first included, as a whole number from 150 to 350. Null means the slicer preset's own temperature is used.",
})

export const BedTemperatureC = Schema.Int.check(Schema.isBetween(bedTemperatureRangeC)).annotate({
	description:
		"The bed temperature in °C for every layer, the first included, as a whole number from 20 to 120. Null means the slicer preset's own temperature is used.",
})

// A Bambu Studio filament preset belongs to one nozzle diameter.
export const FilamentNozzleSetting = Schema.Struct({
	diameterMm: NozzleDiameterMm,
	slicerPreset: SlicerPreset,
	nozzleTemperatureC: Schema.OptionFromNullOr(NozzleTemperatureC),
	recipe: FilamentRecipe.pipe(Schema.withDecodingDefaultKey(Effect.succeed({}))).annotate({
		description:
			"The fan, flow and retraction values that differ from the slicer preset. Leave out a value to keep the preset's. Leaving out recipe sets none.",
	}),
})
export type FilamentNozzleSetting = typeof FilamentNozzleSetting.Type

export const FilamentBedSetting = Schema.Struct({
	bedType: BedType,
	usable: Schema.Boolean.annotate({
		description: "False means the filament must not print on this build plate type.",
	}),
	bedTemperatureC: Schema.OptionFromNullOr(BedTemperatureC),
})
export type FilamentBedSetting = typeof FilamentBedSetting.Type
