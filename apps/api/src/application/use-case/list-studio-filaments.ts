import { Effect, Schema } from "effect"
import type { StudioFilament } from "../../domain/models/studio-filament"
import type { DbError } from "../../domain/repositories/db-error"
import { FilamentRepository } from "../../domain/repositories/filament-repository"
import { studioFilamentsOf } from "../../domain/services/studio-filament"

export const ListStudioFilamentsInput = Schema.Struct({})
export type ListStudioFilamentsInput = typeof ListStudioFilamentsInput.Type

export const listStudioFilaments = (
	_input: ListStudioFilamentsInput,
): Effect.Effect<ReadonlyArray<StudioFilament>, DbError, FilamentRepository> =>
	Effect.gen(function* () {
		const filaments = yield* FilamentRepository
		const all = yield* filaments.findAll()

		return all.flatMap(studioFilamentsOf)
	}).pipe(Effect.withSpan("listStudioFilaments"))
