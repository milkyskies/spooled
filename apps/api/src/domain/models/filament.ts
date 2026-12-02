import { Schema, SchemaTransformation } from "effect"
import { FilamentLimits } from "./filament-limits"
import { FilamentBedSetting, FilamentNozzleSetting } from "./filament-settings"
import { FilamentTest } from "./filament-test"
import { FilamentKey, Name, NonBlankText, ProductLine } from "./values"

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

export const SpeckleColourHex = ColourHex.annotate({
	description: "The fleck colour of a flecked filament such as marble, written as #rrggbb.",
})

export const FilamentNotes = NonBlankText.annotate({
	description: "Free text about the filament.",
})

// The shape Bambu Studio gives its own user filaments, a P and seven hexadecimal digits. The database check on the column is built from this pattern.
export const studioIdPattern = /^P[0-9a-f]{7}$/u

export const StudioFilamentId = Schema.String.annotate({
	description:
		"The filament's identifier in Bambu Studio and on the AMS slot, such as P3a9c0e1. spooled makes it from the filament's id, and it never changes.",
})
	.check(Schema.isPattern(studioIdPattern, { expected: "a P and seven hexadecimal digits" }))
	.pipe(Schema.brand("StudioFilamentId"))
export type StudioFilamentId = typeof StudioFilamentId.Type

export const DiameterMm = Schema.Finite.check(Schema.isGreaterThan(0))

export class Filament extends Schema.Class<Filament>("Filament")({
	id: FilamentId,
	key: FilamentKey,
	productLine: ProductLine,
	studioId: StudioFilamentId,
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
	limits: Schema.OptionFromNullOr(FilamentLimits),
	tests: Schema.Array(FilamentTest).annotate({
		description:
			"The test prints of the filament, newest first. It is tested on a position, nozzle and build plate when its newest current test there passed.",
	}),
	createdAt: Schema.Date,
	updatedAt: Schema.Date,
}) {}
