import { PgClient } from "@effect/sql-pg"
import { sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { migrate } from "drizzle-orm/effect-postgres/migrator"
import { Effect, Layer, Option, Redacted, Schema } from "effect"
import { AlertChannelOff } from "../../domain/services/alert-channel"
import { IdGeneratorLive } from "../../domain/services/id-generator"
import { maxPgMessageBytes } from "./pg-options"
import { RepositoriesLive } from "./repositories-live"

// The database tests empty the database they run in, so they only accept one whose name ends in _test.
export const testDatabaseUrl = Option.fromUndefinedOr(process.env.TEST_DATABASE_URL).pipe(
	Option.filter((value) => URL.canParse(value) && new URL(value).pathname.endsWith("_test")),
)

const SqlTest = PgClient.layer({
	url: Redacted.make(Option.getOrElse(testDatabaseUrl, () => "postgres://unused")),
	maxMessageSize: maxPgMessageBytes,
})

export const TestLive = Layer.mergeAll(RepositoriesLive, IdGeneratorLive, AlertChannelOff).pipe(
	Layer.provideMerge(SqlTest),
)

export const decoded =
	<A, I, B, E, R>(schema: Schema.Codec<A, I>, useCase: (input: A) => Effect.Effect<B, E, R>) =>
	(input: I) =>
		Schema.decodeUnknownEffect(schema)(input).pipe(Effect.flatMap(useCase))

export const emptyDatabase = Effect.gen(function* () {
	const db = yield* makeWithDefaults()

	yield* migrate(db, {
		migrationsFolder: new URL("../../../drizzle/migrations", import.meta.url).pathname,
	})
	yield* db.execute(
		sql`truncate design, filament, nozzle, bed, task, queue_entry, running_print, run_file, alert, alert_phone, print_event, sliced_file, plate_clearance, print_report, command, setting cascade`,
	)
	yield* db.execute(sql`truncate fitted_nozzle, fitted_bed`)
})
