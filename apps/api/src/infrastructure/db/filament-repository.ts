import { asc, eq, sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Layer, Option } from "effect"
import { Filament } from "../../domain/models/filament"
import type { FilamentKey } from "../../domain/models/values"
import {
	type FilamentPatch,
	FilamentRepository,
	type NewFilament,
} from "../../domain/repositories/filament-repository"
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
					.values({
						...filament,
						colourHex: Option.getOrNull(filament.colourHex),
						slicerPreset: Option.getOrNull(filament.slicerPreset),
						speckleColourHex: Option.getOrNull(filament.speckleColourHex),
						notes: Option.getOrNull(filament.notes),
						nozzleTemperatureC: Option.getOrNull(filament.nozzleTemperatureC),
						bedTemperatureC: Option.getOrNull(filament.bedTemperatureC),
					})
					.onConflictDoNothing({ target: filamentTable.key })
					.returning(),
			)

		// Drizzle leaves a column untouched when its value is undefined.
		const update = (key: FilamentKey, patch: FilamentPatch) =>
			filaments.first(
				db
					.update(filamentTable)
					.set({
						name: patch.name,
						brand: patch.brand,
						material: patch.material,
						colourHex: patch.colourHex && Option.getOrNull(patch.colourHex),
						diameterMm: patch.diameterMm,
						slicerPreset: patch.slicerPreset && Option.getOrNull(patch.slicerPreset),
						speckleColourHex: patch.speckleColourHex && Option.getOrNull(patch.speckleColourHex),
						notes: patch.notes && Option.getOrNull(patch.notes),
						nozzleTemperatureC:
							patch.nozzleTemperatureC && Option.getOrNull(patch.nozzleTemperatureC),
						bedTemperatureC: patch.bedTemperatureC && Option.getOrNull(patch.bedTemperatureC),
						updatedAt: sql`now()`,
					})
					.where(eq(filamentTable.key, key))
					.returning(),
			)

		return FilamentRepository.of({ findAll, findByKey, insert, update })
	}),
)
