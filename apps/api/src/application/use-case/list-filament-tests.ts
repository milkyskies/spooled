import { Array as Arr, Effect, Schema } from "effect"
import type { FilamentNotFound } from "../../domain/models/filament-not-found"
import type { FilamentTest } from "../../domain/models/filament-test"
import { FilamentKey } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import { FilamentRepository } from "../../domain/repositories/filament-repository"
import { newestTestFirst } from "../../domain/services/filament-tests"
import { getFilamentByKey } from "./get-filament-by-key"

export const ListFilamentTestsInput = Schema.Struct({
	filamentKey: Schema.optionalKey(FilamentKey).annotate({
		description: "Only the tests of this filament. Leave it out for every filament's.",
	}),
})
export type ListFilamentTestsInput = typeof ListFilamentTestsInput.Type

export const listFilamentTests = (
	input: ListFilamentTestsInput,
): Effect.Effect<ReadonlyArray<FilamentTest>, DbError | FilamentNotFound, FilamentRepository> =>
	Effect.gen(function* () {
		if (input.filamentKey !== undefined) {
			const filament = yield* getFilamentByKey(input.filamentKey)

			return filament.tests
		}

		const filaments = yield* FilamentRepository
		const found = yield* filaments.findAll()

		return Arr.sort(
			found.flatMap(({ tests }) => tests),
			newestTestFirst,
		)
	}).pipe(Effect.withSpan("listFilamentTests"))
