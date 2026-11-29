import { Effect, Option } from "effect"
import type { Filament } from "../../domain/models/filament"
import { FilamentNotFound } from "../../domain/models/filament-not-found"
import type { FilamentKey } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import { FilamentRepository } from "../../domain/repositories/filament-repository"

export const getFilamentByKey = (
	key: FilamentKey,
): Effect.Effect<Filament, DbError | FilamentNotFound, FilamentRepository> =>
	Effect.gen(function* () {
		const filaments = yield* FilamentRepository
		const found = yield* filaments.findByKey(key)

		if (Option.isNone(found)) {
			return yield* new FilamentNotFound({ key })
		}

		return found.value
	}).pipe(Effect.withSpan("getFilamentByKey", { attributes: { "filament.key": key } }))
