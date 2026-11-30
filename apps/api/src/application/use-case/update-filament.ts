import { Effect, Option, Schema, Struct } from "effect"
import {
	ColourHex,
	DiameterMm,
	type Filament,
	FilamentNotes,
	MaterialInput,
	SpeckleColourHex,
} from "../../domain/models/filament"
import { FilamentNotFound } from "../../domain/models/filament-not-found"
import { FilamentKey, Name } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import { FilamentRepository } from "../../domain/repositories/filament-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { FilamentBedSettingsInput, FilamentNozzleSettingsInput } from "./filament-inputs"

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
	nozzleSettings: Schema.optionalKey(
		FilamentNozzleSettingsInput.annotate({
			description:
				"Replaces the whole list of slicer presets, one per nozzle diameter. An empty list clears it. Omit to keep the current list.",
		}),
	),
	bedSettings: Schema.optionalKey(
		FilamentBedSettingsInput.annotate({
			description:
				"Replaces the whole list of build plate settings, one per build plate type. An empty list clears it. Omit to keep the current list.",
		}),
	),
})

export const UpdateFilamentInput = Schema.Struct({
	key: FilamentKey,
	...UpdateFilamentChanges.fields,
})
export type UpdateFilamentInput = typeof UpdateFilamentInput.Type

export const updateFilament = (
	input: UpdateFilamentInput,
): Effect.Effect<Filament, DbError | FilamentNotFound, FilamentRepository | Transactor> =>
	Effect.gen(function* () {
		const filaments = yield* FilamentRepository
		const transactor = yield* Transactor
		const updated = yield* transactor.run(filaments.update(input.key, Struct.omit(input, ["key"])))

		if (Option.isNone(updated)) {
			return yield* new FilamentNotFound({ key: input.key })
		}

		return updated.value
	}).pipe(Effect.withSpan("updateFilament", { attributes: { "filament.key": input.key } }))
