import { Effect, Option, Schema, Struct } from "effect"
import {
	ColourHex,
	DiameterMm,
	type Filament,
	FilamentNotes,
	MaterialInput,
	SpeckleColourHex,
} from "../../domain/models/filament"
import { FilamentLimits } from "../../domain/models/filament-limits"
import { FilamentNotFound } from "../../domain/models/filament-not-found"
import type { TemperatureOutsideLimits } from "../../domain/models/temperature-outside-limits"
import { FilamentKey, Name, ProductLine } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import { FilamentRepository } from "../../domain/repositories/filament-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { temperatureOutsideLimits } from "../../domain/services/filament-limits"
import { requestPresetSync } from "../../domain/services/preset-sync"
import { FilamentBedSettingsInput, FilamentNozzleSettingsInput } from "./filament-inputs"

export const UpdateFilamentChanges = Schema.Struct({
	productLine: Schema.optionalKey(ProductLine),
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
	limits: Schema.optionalKey(
		Schema.OptionFromNullOr(
			FilamentLimits.annotate({
				description:
					"What is safe for the filament. Replaces the whole object. Omit to keep the current limits. Pass null to clear them.",
			}),
		),
	),
})

export const UpdateFilamentInput = Schema.Struct({
	key: FilamentKey,
	...UpdateFilamentChanges.fields,
})
export type UpdateFilamentInput = typeof UpdateFilamentInput.Type

// The whole filament is checked after the write, which holds its row, so a change of the limits and one of the settings at the same moment cannot both pass. A refusal rolls the write back.
const store = (input: UpdateFilamentInput) =>
	Effect.gen(function* () {
		const filaments = yield* FilamentRepository
		const updated = yield* filaments.update(input.key, Struct.omit(input, ["key"]))

		if (Option.isNone(updated)) {
			return yield* new FilamentNotFound({ key: input.key })
		}

		const outside = temperatureOutsideLimits(updated.value)

		if (Option.isSome(outside)) {
			return yield* outside.value
		}

		return updated.value
	})

export const updateFilament = (
	input: UpdateFilamentInput,
): Effect.Effect<
	Filament,
	DbError | FilamentNotFound | TemperatureOutsideLimits,
	FilamentRepository | Transactor
> =>
	Effect.gen(function* () {
		const transactor = yield* Transactor
		const updated = yield* transactor.run(store(input))

		yield* requestPresetSync("filament-changed")

		return updated
	}).pipe(Effect.withSpan("updateFilament", { attributes: { "filament.key": input.key } }))
