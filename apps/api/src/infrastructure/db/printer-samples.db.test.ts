import { describe, expect, layer } from "@effect/vitest"
import { sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Option } from "effect"
import { TestClock } from "effect/testing"
import { getPrinterHistory } from "../../application/use-case/get-printer-history"
import { prunePrinterSamples } from "../../application/use-case/record-printer-sample"
import { PrinterSample } from "../../domain/models/printer-sample"
import { AlertSettingsRepository } from "../../domain/repositories/alert-settings-repository"
import { PrinterSampleRepository } from "../../domain/repositories/printer-sample-repository"
import { emptyDatabase, TestLive, testDatabaseUrl } from "./test-database"

const sampleAt = (minutes: number, nozzle: number) =>
	new PrinterSample({
		at: new Date(minutes * 60_000),
		nozzle: Option.some(nozzle),
		nozzleTarget: Option.some(220),
		bed: Option.none(),
		bedTarget: Option.none(),
		chamber: Option.none(),
	})

const day = 24 * 60

describe.skipIf(Option.isNone(testDatabaseUrl))("printer samples in the database", () => {
	layer(TestLive, { concurrent: false })((it) => {
		it.effect("keeps the first sample of a minute and reads them oldest first", () =>
			Effect.gen(function* () {
				const db = yield* makeWithDefaults()

				yield* emptyDatabase
				yield* db.execute(sql`truncate printer_sample`)

				const samples = yield* PrinterSampleRepository

				yield* samples.insert(sampleAt(5, 100))
				yield* samples.insert(sampleAt(5, 999))
				yield* samples.insert(sampleAt(2, 50))

				const found = yield* samples.findSince(new Date(0))

				expect(found.map(({ at, nozzle }) => [at.getTime() / 60_000, nozzle])).toEqual([
					[2, Option.some(50)],
					[5, Option.some(100)],
				])
			}),
		)

		it.effect("deletes what is older than the 30 days kept", () =>
			Effect.gen(function* () {
				const db = yield* makeWithDefaults()

				yield* emptyDatabase
				yield* db.execute(sql`truncate printer_sample`)
				yield* TestClock.setTime(40 * day * 60_000)

				const samples = yield* PrinterSampleRepository

				yield* samples.insert(sampleAt(5 * day, 1))
				yield* samples.insert(sampleAt(20 * day, 2))
				yield* prunePrinterSamples

				const found = yield* samples.findSince(new Date(0))

				expect(found.map(({ nozzle }) => nozzle)).toEqual([Option.some(2)])
			}).pipe(Effect.provide(TestClock.layer())),
		)

		it.effect("reduces a week of minutes to a few hundred points", () =>
			Effect.gen(function* () {
				const db = yield* makeWithDefaults()

				yield* emptyDatabase
				yield* db.execute(sql`truncate printer_sample`)
				yield* TestClock.setTime(7 * day * 60_000)

				yield* db.execute(
					sql`insert into printer_sample (at, nozzle) select to_timestamp(minute * 60), 200 from generate_series(0, ${7 * day - 1}) as minute`,
				)

				const history = yield* getPrinterHistory({ hours: 168 })

				expect(history.points.length).toBeLessThanOrEqual(300)
				expect(history.bucketMinutes).toBe(34)
			}).pipe(Effect.provide(TestClock.layer())),
		)

		it.effect("reads alert settings stored before the countdown existed as off", () =>
			Effect.gen(function* () {
				const db = yield* makeWithDefaults()

				yield* emptyDatabase
				yield* db.execute(
					sql`insert into setting (key, value) values ('alerts', '{"printFinished":false,"printFailed":true,"printerProblem":true,"printerLost":true,"quietHours":null}'::jsonb) on conflict (key) do update set value = excluded.value`,
				)

				const settings = yield* (yield* AlertSettingsRepository).find()

				expect(settings).toMatchObject({ printFinished: false, printCountdown: false })
			}).pipe(
				// The settings row is shared, so the tests that run after this one must not find it.
				Effect.ensuring(
					makeWithDefaults().pipe(
						Effect.flatMap((db) => db.execute(sql`delete from setting where key = 'alerts'`)),
						Effect.orDie,
					),
				),
			),
		)
	})
})
