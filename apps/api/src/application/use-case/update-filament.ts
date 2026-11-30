import { Effect, Option, Schema, Struct } from "effect"
import {
	ColourHex,
	DiameterMm,
	type Filament,
	FilamentNotes,
	MaterialInput,
	SlicerPreset,
	SpeckleColourHex,
} from "../../domain/models/filament"
import { FilamentNotFound } from "../../domain/models/filament-not-found"
import { FilamentKey, Name } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import { FilamentRepository } from "../../domain/repositories/filament-repository"

export const UpdateFilamentChanges = Schema.Struct({
	name: Schema.optionalKey(Name),
	brand: Schema.optionalKey(Name),
	material: Schema.optionalKey(MaterialInput),
	colourHex: Schema.optionalKey(
		Schema.OptionFromNullOr(
			ColourHex.annotate({
				description: "Omit to keep the current colour. Pass null to clear it.",
			}),
		),
	),
	diameterMm: Schema.optionalKey(DiameterMm),
	slicerPreset: Schema.optionalKey(
		Schema.OptionFromNullOr(
			SlicerPreset.annotate({
				description:
					"The Bambu Studio filament preset name, including the nozzle, such as Generic PETG @BBL X2D 0.4 nozzle. Omit to keep the current one. Pass null to clear it.",
			}),
		),
	),
	speckleColourHex: Schema.optionalKey(
		Schema.OptionFromNullOr(
			SpeckleColourHex.annotate({
				description:
					"The fleck colour of a flecked filament such as marble, written as #rrggbb. Omit to keep the current one. Pass null to clear it.",
			}),
		),
	),
	notes: Schema.optionalKey(
		Schema.OptionFromNullOr(
			FilamentNotes.annotate({
				description:
					"Free text about the filament. Omit to keep the current notes. Pass null to clear them.",
			}),
		),
	),
})

export const UpdateFilamentInput = Schema.Struct({
	key: FilamentKey,
	...UpdateFilamentChanges.fields,
})
export type UpdateFilamentInput = typeof UpdateFilamentInput.Type

export const updateFilament = (
	input: UpdateFilamentInput,
): Effect.Effect<Filament, DbError | FilamentNotFound, FilamentRepository> =>
	Effect.gen(function* () {
		const filaments = yield* FilamentRepository
		const updated = yield* filaments.update(input.key, Struct.omit(input, ["key"]))

		if (Option.isNone(updated)) {
			return yield* new FilamentNotFound({ key: input.key })
		}

		return updated.value
	}).pipe(Effect.withSpan("updateFilament", { attributes: { "filament.key": input.key } }))
