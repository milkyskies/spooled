import { Effect, Schema } from "effect"
import { type FilamentTest, FilamentTestId } from "../../domain/models/filament-test"
import type { FilamentTestNotFound } from "../../domain/models/filament-test-not-found"
import type { DbError } from "../../domain/repositories/db-error"
import type { FilamentRepository } from "../../domain/repositories/filament-repository"
import { FilamentTestRepository } from "../../domain/repositories/filament-test-repository"
import { getFilamentTest } from "./get-filament-test"

export const DeleteFilamentTestInput = Schema.Struct({
	id: FilamentTestId.annotate({ description: "The id of the test, from ListFilamentTests." }),
})
export type DeleteFilamentTestInput = typeof DeleteFilamentTestInput.Type

export const deleteFilamentTest = (
	input: DeleteFilamentTestInput,
): Effect.Effect<
	FilamentTest,
	DbError | FilamentTestNotFound,
	FilamentRepository | FilamentTestRepository
> =>
	Effect.gen(function* () {
		const tests = yield* FilamentTestRepository
		const test = yield* getFilamentTest(input.id)

		yield* tests.remove(input.id)

		return test
	}).pipe(Effect.withSpan("deleteFilamentTest", { attributes: { "filament_test.id": input.id } }))
