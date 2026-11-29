import { Effect, Schema } from "effect"
import type { Filament } from "../../domain/models/filament"
import type { DbError } from "../../domain/repositories/db-error"
import { FilamentRepository } from "../../domain/repositories/filament-repository"

export const ListFilamentsInput = Schema.Struct({})
export type ListFilamentsInput = typeof ListFilamentsInput.Type

export const listFilaments = (
	_input: ListFilamentsInput,
): Effect.Effect<ReadonlyArray<Filament>, DbError, FilamentRepository> =>
	Effect.gen(function* () {
		const filaments = yield* FilamentRepository

		return yield* filaments.findAll()
	}).pipe(Effect.withSpan("listFilaments"))
