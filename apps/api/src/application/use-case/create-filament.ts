import { Effect, Option, Schema } from "effect"
import { DuplicateFilamentKey } from "../../domain/models/duplicate-filament-key"
import { DuplicateStudioId } from "../../domain/models/duplicate-studio-id"
import {
	ColourHex,
	DiameterMm,
	type Filament,
	FilamentId,
	FilamentNotes,
	MaterialInput,
	SpeckleColourHex,
} from "../../domain/models/filament"
import { FilamentLimits } from "../../domain/models/filament-limits"
import type { TemperatureOutsideLimits } from "../../domain/models/temperature-outside-limits"
import { FilamentKey, Name, ProductLine } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import { FilamentRepository } from "../../domain/repositories/filament-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { temperatureOutsideLimits } from "../../domain/services/filament-limits"
import { IdGenerator } from "../../domain/services/id-generator"
import { requestPresetSync } from "../../domain/services/preset-sync"
import { studioIdOf } from "../../domain/services/studio-filament"
import { FilamentBedSettingsInput, FilamentNozzleSettingsInput } from "./filament-inputs"

export const CreateFilamentInput = Schema.Struct({
	key: FilamentKey.annotate({
		description:
			"The filament's lasting short name, lowercase with hyphens, such as elegoo-rapid-petg-white. Designs use it to name the filament.",
	}),
	productLine: ProductLine,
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
	limits: Schema.OptionFromOptionalNullOr(FilamentLimits).annotate({
		description:
			"What is safe for the filament, as one whole object. Leave it out until the owner or a source gives it.",
	}),
})
export type CreateFilamentInput = typeof CreateFilamentInput.Type

export const createFilament = (
	input: CreateFilamentInput,
): Effect.Effect<
	Filament,
	DbError | DuplicateFilamentKey | DuplicateStudioId | TemperatureOutsideLimits,
	FilamentRepository | IdGenerator | Transactor
> =>
	Effect.gen(function* () {
		const filaments = yield* FilamentRepository
		const ids = yield* IdGenerator
		const transactor = yield* Transactor
		const id = FilamentId.make(yield* ids.nextId())

		const filament = {
			id,
			key: input.key,
			productLine: input.productLine,
			studioId: studioIdOf(id),
			name: input.name,
			brand: input.brand,
			material: input.material,
			colourHex: input.colourHex,
			diameterMm: Option.getOrElse(input.diameterMm, () => 1.75),
			speckleColourHex: input.speckleColourHex,
			notes: input.notes,
			nozzleSettings: input.nozzleSettings ?? [],
			bedSettings: input.bedSettings ?? [],
			limits: input.limits,
		}
		const outside = temperatureOutsideLimits(filament)

		if (Option.isSome(outside)) {
			return yield* outside.value
		}

		// A filament with the same key holds the same identifier only when the key is taken, which the insert reports.
		const taken = Option.filter(
			yield* filaments.findByStudioId(filament.studioId),
			(other) => other.key !== input.key,
		)

		if (Option.isSome(taken)) {
			return yield* new DuplicateStudioId({
				key: input.key,
				studioId: filament.studioId,
				takenBy: taken.value.key,
			})
		}

		const inserted = yield* transactor.run(filaments.insert(filament))

		if (Option.isNone(inserted)) {
			return yield* new DuplicateFilamentKey({ key: input.key })
		}

		yield* requestPresetSync("filament-changed")

		return inserted.value
	}).pipe(Effect.withSpan("createFilament", { attributes: { "filament.key": input.key } }))
