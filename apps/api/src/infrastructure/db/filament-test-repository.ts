import { eq, sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Layer, Option, Schema } from "effect"
import type { FilamentTestId } from "../../domain/models/filament-test"
import { FilamentKey } from "../../domain/models/values"
import {
	type FilamentTestPatch,
	FilamentTestRepository,
	type NewFilamentTest,
} from "../../domain/repositories/filament-test-repository"
import { rowReaders, wrapDbError } from "./query"
import { filamentTable, filamentTestTable } from "./schema"

const filamentKeys = rowReaders(Schema.Struct({ key: FilamentKey }))

export const FilamentTestRepositoryLive = Layer.effect(
	FilamentTestRepository,
	Effect.gen(function* () {
		const db = yield* makeWithDefaults()

		const findFilamentKey = (id: FilamentTestId) =>
			filamentKeys
				.first(
					db
						.select({ key: filamentTable.key })
						.from(filamentTestTable)
						.innerJoin(filamentTable, eq(filamentTestTable.filamentId, filamentTable.id))
						.where(eq(filamentTestTable.id, id)),
				)
				.pipe(Effect.map(Option.map(({ key }) => key)))

		const insert = (test: NewFilamentTest) =>
			wrapDbError(
				db
					.insert(filamentTestTable)
					.values({
						...test,
						notes: Option.getOrNull(test.notes),
						printJobId: Option.getOrNull(test.printJobId),
						nozzleTemperatureC: Option.getOrNull(test.nozzleTemperatureC),
						bedTemperatureC: Option.getOrNull(test.bedTemperatureC),
					})
					.pipe(Effect.asVoid),
			)

		// Drizzle leaves a column untouched when its value is undefined.
		const update = (id: FilamentTestId, patch: FilamentTestPatch) =>
			wrapDbError(
				db
					.update(filamentTestTable)
					.set({
						testedAt: patch.testedAt,
						passed: patch.passed,
						notes: patch.notes && Option.getOrNull(patch.notes),
						printJobId: patch.printJobId && Option.getOrNull(patch.printJobId),
						updatedAt: sql`now()`,
					})
					.where(eq(filamentTestTable.id, id))
					.pipe(Effect.asVoid),
			)

		const remove = (id: FilamentTestId) =>
			wrapDbError(
				db.delete(filamentTestTable).where(eq(filamentTestTable.id, id)).pipe(Effect.asVoid),
			)

		return FilamentTestRepository.of({ findFilamentKey, insert, update, remove })
	}),
)
