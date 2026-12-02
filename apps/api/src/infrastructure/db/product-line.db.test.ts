import { readFileSync } from "node:fs"
import { describe, expect, layer } from "@effect/vitest"
import { sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Option } from "effect"
import { CreateFilamentInput, createFilament } from "../../application/use-case/create-filament"
import { listFilaments } from "../../application/use-case/list-filaments"
import { UpdateFilamentInput, updateFilament } from "../../application/use-case/update-filament"
import { decoded, emptyDatabase, TestLive, testDatabaseUrl } from "./test-database"

const addFilament = decoded(CreateFilamentInput, createFilament)
const changeFilament = decoded(UpdateFilamentInput, updateFilament)

const white = {
	key: "elegoo-rapid-petg-white",
	productLine: "elegoo-rapid-petg",
	name: "Rapid PETG white",
	brand: "ELEGOO",
	material: "PETG",
}

describe.skipIf(Option.isNone(testDatabaseUrl))(
	"a filament's product line, against Postgres",
	() => {
		layer(TestLive, { excludeTestServices: true, concurrent: false })((it) => {
			it.effect("keeps the line it is created with and changes it on an update", () =>
				Effect.gen(function* () {
					yield* emptyDatabase

					const created = yield* addFilament(white)

					expect(created.productLine).toBe("elegoo-rapid-petg")

					const renamed = yield* changeFilament({ key: white.key, name: "Rapid PETG ivory" })

					expect(renamed.productLine).toBe("elegoo-rapid-petg")

					yield* changeFilament({ key: white.key, productLine: "elegoo-petg" })

					const [listed] = yield* listFilaments({})

					expect(listed?.productLine).toBe("elegoo-petg")
				}),
			)

			it.effect("gives every filament from before the lines its own key as its line", () =>
				Effect.gen(function* () {
					yield* emptyDatabase

					const db = yield* makeWithDefaults()

					yield* addFilament(white)

					const migration = readFileSync(
						new URL(
							"../../../drizzle/migrations/20261202132637_filament_product_line/migration.sql",
							import.meta.url,
						),
						"utf8",
					)
					const backfill = migration
						.split("--> statement-breakpoint")
						.map((statement) => statement.trim())
						.find((statement) => statement.startsWith("UPDATE"))

					if (backfill === undefined) return expect.unreachable("the migration fills no lines")

					yield* db.execute(sql`update filament set product_line = 'unset'`)
					yield* db.execute(sql.raw(backfill))

					const [filament] = yield* listFilaments({})

					expect(filament?.productLine).toBe(white.key)
				}),
			)
		})
	},
)
