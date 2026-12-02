import { readFileSync } from "node:fs"
import { describe, expect, layer } from "@effect/vitest"
import { sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Option, Result } from "effect"
import { CreateFilamentInput, createFilament } from "../../application/use-case/create-filament"
import { listFilaments } from "../../application/use-case/list-filaments"
import { listStudioFilaments } from "../../application/use-case/list-studio-filaments"
import { UpdateFilamentInput, updateFilament } from "../../application/use-case/update-filament"
import { studioIdOf } from "../../domain/services/studio-filament"
import { decoded, emptyDatabase, TestLive, testDatabaseUrl } from "./test-database"

const addFilament = decoded(CreateFilamentInput, createFilament)
const changeFilament = decoded(UpdateFilamentInput, updateFilament)

const blackNozzle = {
	diameterMm: 0.4 as const,
	slicerPreset: "Elegoo PETG @BBL X2D 0.4 nozzle",
	nozzleTemperatureC: 250,
	recipe: { flowRatio: 0.96, fanMaxSpeedPercent: 40, noFanFirstLayers: 3 },
}

const black = {
	key: "elegoo-petg-black",
	productLine: "elegoo-petg",
	name: "PETG black",
	brand: "ELEGOO",
	material: "PETG",
	nozzleSettings: [blackNozzle],
	bedSettings: [{ bedType: "Textured PEI Plate" as const, usable: true, bedTemperatureC: 70 }],
}

describe.skipIf(Option.isNone(testDatabaseUrl))(
	"a filament's Studio recipe, against Postgres",
	() => {
		layer(TestLive, { excludeTestServices: true, concurrent: false })((it) => {
			it.effect("keeps the identifier and the recipe, and lists them for fab", () =>
				Effect.gen(function* () {
					yield* emptyDatabase

					const created = yield* addFilament(black)

					expect(created.studioId).toBe(studioIdOf(created.id))
					expect(created.nozzleSettings[0]?.recipe).toMatchObject({
						flowRatio: Option.some(0.96),
						fanMaxSpeedPercent: Option.some(40),
						noFanFirstLayers: Option.some(3),
						retractionLengthMm: Option.none(),
					})

					const renamed = yield* changeFilament({ key: black.key, name: "PETG black matte" })

					expect(renamed.studioId).toBe(created.studioId)
					expect(renamed.nozzleSettings).toEqual(created.nozzleSettings)

					yield* changeFilament({
						key: black.key,
						nozzleSettings: [{ ...blackNozzle, recipe: { retractionSpeedMmPerS: 30 } }],
					})

					const [studio] = yield* listStudioFilaments({})

					expect(studio).toMatchObject({
						filamentKey: black.key,
						studioId: created.studioId,
						name: "PETG black matte @BBL X2D 0.4 nozzle",
						basePreset: "Elegoo PETG @BBL X2D 0.4 nozzle",
						diameterMm: 0.4,
					})
					expect(studio?.settings).toEqual({
						nozzle_temperature: 250,
						nozzle_temperature_initial_layer: 250,
						textured_plate_temp: 70,
						textured_plate_temp_initial_layer: 70,
						filament_retraction_speed: 30,
					})
				}),
			)

			it.effect("refuses a recipe value outside its range", () =>
				Effect.gen(function* () {
					yield* emptyDatabase
					yield* addFilament(black)

					const refused = yield* Effect.result(
						changeFilament({
							key: black.key,
							nozzleSettings: [{ ...blackNozzle, recipe: { fanMinSpeedPercent: 101 } }],
						}),
					)

					expect(Result.isFailure(refused)).toBe(true)
				}),
			)

			it.effect(
				"gives every filament from before the recipes the identifier the app would make",
				() =>
					Effect.gen(function* () {
						yield* emptyDatabase

						const db = yield* makeWithDefaults()
						const created = yield* addFilament(black)
						const migration = readFileSync(
							new URL(
								"../../../drizzle/migrations/20261202035835_filament_studio_recipes/migration.sql",
								import.meta.url,
							),
							"utf8",
						)
						const backfill = migration
							.split("--> statement-breakpoint")
							.map((statement) => statement.trim())
							.find((statement) => statement.startsWith("UPDATE"))

						if (backfill === undefined)
							return expect.unreachable("the migration fills no identifiers")

						yield* db.execute(sql`update filament set studio_id = null`)
						yield* db.execute(sql.raw(backfill))

						const [filament] = yield* listFilaments({})

						expect(filament?.studioId).toBe(created.studioId)
					}),
			)
		})
	},
)
