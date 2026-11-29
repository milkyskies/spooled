import { asc, eq } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Layer, Option } from "effect"
import { Filament } from "../../domain/models/filament"
import type { FilamentKey } from "../../domain/models/values"
import { FilamentRepository, type NewFilament } from "../../domain/repositories/filament-repository"
import { rowReaders } from "./query"
import { filamentTable } from "./schema"

const filaments = rowReaders(Filament)

export const FilamentRepositoryLive = Layer.effect(
	FilamentRepository,
	Effect.gen(function* () {
		const db = yield* makeWithDefaults()

		const findAll = () =>
			filaments.many(db.select().from(filamentTable).orderBy(asc(filamentTable.key)))

		const findByKey = (key: FilamentKey) =>
			filaments.first(db.select().from(filamentTable).where(eq(filamentTable.key, key)))

		const insert = (filament: NewFilament) =>
			filaments.first(
				db
					.insert(filamentTable)
					.values({ ...filament, colourHex: Option.getOrNull(filament.colourHex) })
					.onConflictDoNothing({ target: filamentTable.key })
					.returning(),
			)

		return FilamentRepository.of({ findAll, findByKey, insert })
	}),
)
