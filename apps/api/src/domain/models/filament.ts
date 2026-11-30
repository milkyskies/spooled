import { Schema, SchemaTransformation } from "effect"
import { BedType } from "./bed"
import { NozzleDiameterMm } from "./nozzle"
import { FilamentKey, Name, NonBlankText } from "./values"

export const FilamentId = Schema.String.check(Schema.isUUID()).pipe(Schema.brand("FilamentId"))
export type FilamentId = typeof FilamentId.Type

// The database check on the material column is built from this pattern.
export const materialPattern = /^[A-Z][A-Z0-9+-]*(_SUPPORT)?$/u

const materialDescription =
	"The kind of plastic in capitals, such as PETG, TPU, PLA, ASA, PA-CF, PC or PVA. A support filament ends in _SUPPORT, such as PLA_SUPPORT. OTHER stands for a plastic with no name of its own."

const materialExamples = ["PETG", "TPU", "PLA", "ASA", "PA-CF", "PC", "PVA", "PLA_SUPPORT"]

export const Material = Schema.String.annotate({
	description: materialDescription,
	examples: materialExamples,
})
	.check(
		Schema.isPattern(materialPattern, {
			expected:
				"a material that starts with a letter and holds only letters, digits, + and -, optionally ending in _SUPPORT, such as PA-CF",
		}),
	)
	.pipe(Schema.brand("Material"))
export type Material = typeof Material.Type

export const MaterialInput = Schema.String.annotate({
	description: `${materialDescription} Surrounding spaces are removed and letters are capitalised.`,
	examples: materialExamples,
}).pipe(
	Schema.decodeTo(
		Material,
		SchemaTransformation.transform({
			decode: (text: string) => text.trim().toUpperCase(),
			encode: (material: string) => material,
		}),
	),
)

export const ColourHex = Schema.String.check(
	Schema.isPattern(/^#[0-9a-fA-F]{6}$/u, { expected: "a colour written as #rrggbb" }),
)

export const SlicerPreset = Name.annotate({
	description:
		"The Bambu Studio filament preset name for this nozzle diameter, such as Generic PETG @BBL X2D 0.4 nozzle.",
})

export const SpeckleColourHex = ColourHex.annotate({
	description: "The fleck colour of a flecked filament such as marble, written as #rrggbb.",
})

export const FilamentNotes = NonBlankText.annotate({
	description: "Free text about the filament.",
})

export const DiameterMm = Schema.Finite.check(Schema.isGreaterThan(0))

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

export class Filament extends Schema.Class<Filament>("Filament")({
	id: FilamentId,
	key: FilamentKey,
	name: Name,
	brand: Name,
	material: Material,
	colourHex: Schema.OptionFromNullOr(ColourHex),
	diameterMm: DiameterMm,
	speckleColourHex: Schema.OptionFromNullOr(SpeckleColourHex),
	notes: Schema.OptionFromNullOr(FilamentNotes),
	// Smallest diameter first, and bed types in the order Bambu Studio lists them.
	nozzleSettings: Schema.Array(FilamentNozzleSetting),
	bedSettings: Schema.Array(FilamentBedSetting),
	createdAt: Schema.Date,
	updatedAt: Schema.Date,
}) {}
