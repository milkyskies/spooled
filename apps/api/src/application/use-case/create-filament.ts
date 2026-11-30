import { Effect, Option, Schema } from "effect"
import { DuplicateFilamentKey } from "../../domain/models/duplicate-filament-key"
import {
	ColourHex,
	DiameterMm,
	type Filament,
	FilamentId,
	FilamentNotes,
	MaterialInput,
	SpeckleColourHex,
} from "../../domain/models/filament"
import { FilamentKey, Name } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import { FilamentRepository } from "../../domain/repositories/filament-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { IdGenerator } from "../../domain/services/id-generator"
import { FilamentBedSettingsInput, FilamentNozzleSettingsInput } from "./filament-inputs"

export const CreateFilamentInput = Schema.Struct({
	key: FilamentKey.annotate({
		description:
			"The filament's lasting short name, lowercase with hyphens, such as elegoo-rapid-petg-white. Designs use it to name the filament.",
	}),
	name: Name,
	brand: Name,
	material: MaterialInput,
	colourHex: Schema.OptionFromOptionalNullOr(ColourHex),
	diameterMm: Schema.OptionFromOptionalNullOr(
		DiameterMm.annotate({ description: "Defaults to 1.75." }),
	),
	speckleColourHex: Schema.OptionFromOptionalNullOr(SpeckleColourHex),
	notes: Schema.OptionFromOptionalNullOr(FilamentNotes),
	nozzleSettings: Schema.optionalKey(FilamentNozzleSettingsInput),
	bedSettings: Schema.optionalKey(FilamentBedSettingsInput),
})
export type CreateFilamentInput = typeof CreateFilamentInput.Type

export const createFilament = (
	input: CreateFilamentInput,
): Effect.Effect<
	Filament,
	DbError | DuplicateFilamentKey,
	FilamentRepository | IdGenerator | Transactor
> =>
	Effect.gen(function* () {
		const filaments = yield* FilamentRepository
		const ids = yield* IdGenerator
		const transactor = yield* Transactor
		const id = FilamentId.make(yield* ids.nextId())

		const inserted = yield* transactor.run(
			filaments.insert({
				id,
				key: input.key,
				name: input.name,
				brand: input.brand,
				material: input.material,
				colourHex: input.colourHex,
				diameterMm: Option.getOrElse(input.diameterMm, () => 1.75),
				speckleColourHex: input.speckleColourHex,
				notes: input.notes,
				nozzleSettings: input.nozzleSettings ?? [],
				bedSettings: input.bedSettings ?? [],
			}),
		)

		if (Option.isNone(inserted)) {
			return yield* new DuplicateFilamentKey({ key: input.key })
		}

		return inserted.value
	}).pipe(Effect.withSpan("createFilament", { attributes: { "filament.key": input.key } }))
