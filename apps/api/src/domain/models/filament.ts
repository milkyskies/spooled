import { Schema } from "effect"
import { FilamentKey, Name } from "./values"

export const FilamentId = Schema.String.check(Schema.isUUID()).pipe(Schema.brand("FilamentId"))
export type FilamentId = typeof FilamentId.Type

export const Material = Schema.Literals(["PETG", "TPU", "PLA", "PLA_SUPPORT", "OTHER"])
export type Material = typeof Material.Type

export const ColourHex = Schema.String.check(
	Schema.isPattern(/^#[0-9a-fA-F]{6}$/u, { expected: "a colour written as #rrggbb" }),
)

export const DiameterMm = Schema.Finite.check(Schema.isGreaterThan(0))

export class Filament extends Schema.Class<Filament>("Filament")({
	id: FilamentId,
	key: FilamentKey,
	name: Name,
	brand: Name,
	material: Material,
	colourHex: Schema.OptionFromNullOr(ColourHex),
	diameterMm: DiameterMm,
	createdAt: Schema.Date,
	updatedAt: Schema.Date,
}) {}
