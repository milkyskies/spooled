import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer, Option, Schema } from "effect"
import { DuplicateFilamentKey } from "../../domain/models/duplicate-filament-key"
import { Filament } from "../../domain/models/filament"
import { FilamentRepository } from "../../domain/repositories/filament-repository"
import { IdGenerator } from "../../domain/services/id-generator"
import { CreateFilamentInput, createFilament } from "./create-filament"

const StubIdGenerator = Layer.succeed(IdGenerator, {
	nextId: () => Effect.succeed("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10"),
})

const InMemoryFilamentRepository = Layer.sync(FilamentRepository, () => {
	const stored = new Map<string, Filament>()

	return {
		findAll: () => Effect.sync(() => [...stored.values()]),
		findByKey: (key) => Effect.sync(() => Option.fromNullishOr(stored.get(key))),
		insert: (filament) =>
			Effect.sync(() => {
				if (stored.has(filament.key)) return Option.none()

				const inserted = new Filament({
					...filament,
					createdAt: new Date(0),
					updatedAt: new Date(0),
				})
				stored.set(filament.key, inserted)

				return Option.some(inserted)
			}),
		update: () => Effect.die("not used"),
	}
})

const TestLive = Layer.mergeAll(StubIdGenerator, InMemoryFilamentRepository)

describe("createFilament", () => {
	it.effect("rejects a key that is already recorded as a conflict", () =>
		Effect.gen(function* () {
			const input = yield* Schema.decodeUnknownEffect(CreateFilamentInput)({
				key: "elegoo-rapid-petg-white",
				name: "Rapid PETG White",
				brand: "ELEGOO",
				material: "PETG",
			})
			yield* createFilament(input)

			const error = yield* Effect.flip(createFilament(input))

			expect(error).toStrictEqual(new DuplicateFilamentKey({ key: input.key }))
		}).pipe(Effect.provide(TestLive)),
	)
})
