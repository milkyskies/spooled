import { cpSync, mkdtempSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, expect, layer } from "@effect/vitest"
import { sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { migrate } from "drizzle-orm/effect-postgres/migrator"
import { Effect, Option, Schema } from "effect"
import { TestLive, testDatabaseUrl } from "./test-database"

const migrations = new URL("../../../drizzle/migrations", import.meta.url).pathname

const Rows = Schema.Struct({ rows: Schema.Array(Schema.Record(Schema.String, Schema.Unknown)) })

const rowsOf = (result: unknown) =>
	Schema.decodeUnknownEffect(Rows)(result).pipe(Effect.map(({ rows }) => rows))

const versionsMigration = "plate_versions"

// The migrations as they stood before plate versions, copied so that the last one can be applied on its own.
const beforeVersions = () => {
	const folder = mkdtempSync(join(tmpdir(), "migrations-"))

	cpSync(migrations, folder, {
		recursive: true,
		filter: (source) => !source.includes(versionsMigration),
	})

	return folder
}

describe.skipIf(Option.isNone(testDatabaseUrl))("the plate versions migration", () => {
	layer(TestLive, { concurrent: false })((it) => {
		it.effect(
			"gives every plate version 1 and links its prints, those matched by name too, changing no row",
			() =>
				Effect.gen(function* () {
					const db = yield* makeWithDefaults()

					yield* db.execute(sql`drop schema if exists drizzle cascade`)
					yield* db.execute(sql`drop schema public cascade`)
					yield* db.execute(sql`create schema public`)
					yield* migrate(db, { migrationsFolder: beforeVersions() })

					const design = "01902d4e-7a1c-7c3f-bf2a-000000000001"
					const hooks = "01902d4e-7a1c-7c3f-bf2a-000000000011"
					const clips = "01902d4e-7a1c-7c3f-bf2a-000000000012"
					const first = "01902d4e-7a1c-7c3f-bf2a-000000000021"
					const second = "01902d4e-7a1c-7c3f-bf2a-000000000022"
					const loose = "01902d4e-7a1c-7c3f-bf2a-000000000023"
					const failure = "01902d4e-7a1c-7c3f-bf2a-000000000024"
					const trial = "01902d4e-7a1c-7c3f-bf2a-000000000025"
					const unplaced = "01902d4e-7a1c-7c3f-bf2a-000000000026"

					yield* db.execute(
						sql`insert into design (id, slug, name, status) values (${design}, 'banto-mount', 'Banto mount', 'modelled')`,
					)
					yield* db.execute(
						sql`insert into plate (id, design_id, name, created_at) values (${hooks}, ${design}, 'hook-coupon', '2026-11-01T00:00:00Z'), (${clips}, ${design}, 'cable-clips', '2026-11-02T00:00:00Z')`,
					)
					yield* db.execute(
						sql`insert into print_job (id, started_at, outcome, purpose, source, plate_id) values
						(${first}, '2026-11-03T00:00:00Z', 'success', 'stock', 'manual', ${hooks}),
						(${second}, '2026-11-04T00:00:00Z', 'failed', 'stock', 'manual', ${hooks}),
						(${loose}, '2026-11-05T00:00:00Z', 'success', 'personal', 'manual', null),
						(${unplaced}, '2026-11-08T00:00:00Z', 'success', 'personal', 'manual', null)`,
					)

					yield* db.execute(sql`update print_job set plate = 'hook-coupon' where id = ${unplaced}`)
					yield* db.execute(
						sql`insert into print_job (id, started_at, outcome, purpose, source, plate, design_id) values
						(${failure}, '2026-11-06T00:00:00Z', 'failed', 'stock', 'printer', 'hook-coupon', ${design}),
						(${trial}, '2026-11-07T00:00:00Z', 'success', 'test', 'printer', 'cable-clips', ${design})`,
					)

					const before = yield* rowsOf(yield* db.execute(sql`select * from print_job order by id`))

					yield* migrate(db, { migrationsFolder: migrations })

					const versions = yield* rowsOf(
						yield* db.execute(
							sql`select plate_id, number, verdict, uncommitted, commit, created_at from plate_version order by plate_id`,
						),
					)
					const links = yield* rowsOf(
						yield* db.execute(
							sql`select l.print_job_id, v.plate_id, v.number from plate_version_print l join plate_version v on v.id = l.plate_version_id order by l.print_job_id`,
						),
					)
					const after = yield* rowsOf(yield* db.execute(sql`select * from print_job order by id`))

					expect(
						versions.map((row) => [row.plate_id, row.number, row.verdict, row.commit]),
					).toEqual([
						[hooks, 1, "untested", null],
						[clips, 1, "untested", null],
					])
					expect(links.map((row) => [row.print_job_id, row.plate_id, row.number])).toEqual([
						[first, hooks, 1],
						[second, hooks, 1],
						[failure, hooks, 1],
						[trial, clips, 1],
					])
					expect(after).toEqual(before)
				}),
		)
	})
})
