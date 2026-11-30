import { Effect, Option, Schema, Struct } from "effect"
import { ColourHex, DiameterMm, type Filament, Material } from "../../domain/models/filament"
import { FilamentNotFound } from "../../domain/models/filament-not-found"
import { FilamentKey, Name } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import { FilamentRepository } from "../../domain/repositories/filament-repository"

export const UpdateFilamentChanges = Schema.Struct({
	name: Schema.optionalKey(Name),
	brand: Schema.optionalKey(Name),
	material: Schema.optionalKey(Material),
	colourHex: Schema.optionalKey(
		Schema.OptionFromNullOr(
			ColourHex.annotate({
				description: "Omit to keep the current colour. Pass null to clear it.",
			}),
		),
	),
	diameterMm: Schema.optionalKey(DiameterMm),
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
