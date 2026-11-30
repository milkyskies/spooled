import { Effect, Option } from "effect"
import type { FilamentTestId } from "../../domain/models/filament-test"
import { FilamentTestNotFound } from "../../domain/models/filament-test-not-found"
import { FilamentRepository } from "../../domain/repositories/filament-repository"
import { FilamentTestRepository } from "../../domain/repositories/filament-test-repository"

export const getFilamentTest = (id: FilamentTestId) =>
	Effect.gen(function* () {
		const tests = yield* FilamentTestRepository
		const filaments = yield* FilamentRepository
		const key = yield* tests.findFilamentKey(id)

		if (Option.isNone(key)) {
			return yield* new FilamentTestNotFound({ id })
		}

		const filament = yield* filaments.findByKey(key.value)
		const found = Option.flatMap(filament, ({ tests }) =>
			Option.fromNullishOr(tests.find((test) => test.id === id)),
		)

		if (Option.isNone(found)) {
			return yield* new FilamentTestNotFound({ id })
		}

		return found.value
	})
