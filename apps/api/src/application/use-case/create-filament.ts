import { Effect, Option, Schema } from "effect"
import { DuplicateFilamentKey } from "../../domain/models/duplicate-filament-key"
import {
	ColourHex,
	DiameterMm,
	type Filament,
	FilamentId,
	Material,
} from "../../domain/models/filament"
import { FilamentKey, Name } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import { FilamentRepository } from "../../domain/repositories/filament-repository"
import { IdGenerator } from "../../domain/services/id-generator"

export const CreateFilamentInput = Schema.Struct({
	key: FilamentKey.annotate({
		description:
			"The table key in tools/print/filaments.toml of the fab repository, such as elegoo-rapid-petg-white.",
	}),
	name: Name,
	brand: Name,
	material: Material,
	colourHex: Schema.OptionFromOptionalNullOr(ColourHex),
	diameterMm: Schema.OptionFromOptionalNullOr(
		DiameterMm.annotate({ description: "Defaults to 1.75." }),
	),
})
export type CreateFilamentInput = typeof CreateFilamentInput.Type

export const createFilament = (
	input: CreateFilamentInput,
): Effect.Effect<Filament, DbError | DuplicateFilamentKey, FilamentRepository | IdGenerator> =>
	Effect.gen(function* () {
		const filaments = yield* FilamentRepository
		const ids = yield* IdGenerator
		const id = FilamentId.make(yield* ids.nextId())

		const inserted = yield* filaments.insert({
			id,
			key: input.key,
			name: input.name,
			brand: input.brand,
			material: input.material,
			colourHex: input.colourHex,
			diameterMm: Option.getOrElse(input.diameterMm, () => 1.75),
		})

		if (Option.isNone(inserted)) {
			return yield* new DuplicateFilamentKey({ key: input.key })
		}

		return inserted.value
	}).pipe(Effect.withSpan("createFilament", { attributes: { "filament.key": input.key } }))
