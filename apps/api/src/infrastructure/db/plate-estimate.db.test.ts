import { describe, expect, layer } from "@effect/vitest"
import { sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Layer, Option, Schema, Stream } from "effect"
import { SqlClient } from "effect/sql"
import { TestClock } from "effect/testing"
import { CreateDesignInput, createDesign } from "../../application/use-case/create-design"
import { CreateFilamentInput, createFilament } from "../../application/use-case/create-filament"
import { CreatePlateInput, createPlate } from "../../application/use-case/create-plate"
import { followPrinter } from "../../application/use-case/follow-printer"
import { listSpools } from "../../application/use-case/list-spools"
import { LoadSpoolInput, loadSpool } from "../../application/use-case/load-spool"
import { RecordPrintJobInput, recordPrintJob } from "../../application/use-case/record-print-job"
import {
	RecordSpoolPurchaseInput,
	recordSpoolPurchase,
} from "../../application/use-case/record-spool-purchase"
import { UpdatePlateInput, updatePlate } from "../../application/use-case/update-plate"
import { PrinterEvent, type PrinterStatus } from "../../domain/models/printer-report"
import type { SlicedFilament } from "../../domain/models/sliced-filament"
import { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import { PrintStartsInMemory } from "../../domain/services/print-starts"
import { PrinterCommandsInMemory } from "../../domain/services/printer-commands"
import { PrinterErrorTextsNone } from "../../domain/services/printer-error-texts"
import { PrinterFeed } from "../../domain/services/printer-feed"
import { PrinterFiles, SliceUnavailable } from "../../domain/services/printer-files"
import { PrinterMonitorLive } from "../../domain/services/printer-monitor"
import { StudioJobsInMemory } from "../../domain/services/studio-jobs"
import { TrayReadingsLive } from "../../domain/services/tray-readings"
import { decoded, emptyDatabase, TestLive, testDatabaseUrl } from "./test-database"

const addDesign = decoded(CreateDesignInput, createDesign)
const addFilament = decoded(CreateFilamentInput, createFilament)
const buySpool = decoded(RecordSpoolPurchaseInput, recordSpoolPurchase)
const addPlate = decoded(CreatePlateInput, createPlate)
const changePlate = decoded(UpdatePlateInput, updatePlate)
const load = decoded(LoadSpoolInput, loadSpool)
const recordJob = decoded(RecordPrintJobInput, recordPrintJob)

const sliced = (grams: number) => ({
	filaments: [{ filamentKey: "petg-white", grams }],
	slice: { current: true, changed: [] },
})

// The hook-coupon plate, with its one white spool in ams1-3.
const workshop = Effect.gen(function* () {
	yield* emptyDatabase
	yield* addDesign({ slug: "banto-mount", name: "Banto mount" })
	yield* addFilament({
		key: "petg-white",
		productLine: "petg-white",
		name: "PETG white",
		brand: "ELEGOO",
		material: "PETG",
	})
	const spool = yield* buySpool({
		filamentKey: "petg-white",
		shop: "Amazon",
		purchasedOn: "2026-11-20",
		priceYen: 2400,
		netGrams: 1000,
	})
	yield* load({ slot: "ams1-3", spoolId: spool.id })
	const plate = yield* addPlate({
		designSlug: "banto-mount",
		name: "hook-coupon",
		outputs: [],
		...sliced(53.22),
	})

	return { plate, spool }
})

const report = (status: PrinterStatus) => PrinterEvent.Reported({ status })

// The printer prepares the run before it names its plate.
const preparing = [
	PrinterEvent.Connected(),
	report({ gcodeState: "IDLE" }),
	report({ gcodeState: "PREPARE" }),
]

// Tray code 2 is the slot ams1-3.
const running = report({
	gcodeState: "RUNNING",
	subtaskName: "hook-coupon",
	taskId: "7",
	trayMapping: [2],
})

const finished = report({ gcodeState: "FINISH", progress: 100 })

const noFile = Effect.fail(new SliceUnavailable({ kind: "unread", reason: "no file was found" }))

type Database = Layer.Success<typeof TestLive>

type Following = {
	readonly beforePlateIsRead?: Effect.Effect<unknown, unknown, Database>
	readonly duringPrint?: Effect.Effect<unknown, unknown, Database>
	readonly end?: ReadonlyArray<PrinterEvent>
	readonly file?: Effect.Effect<ReadonlyArray<SlicedFilament>, SliceUnavailable>
}

// The database stamps each change of a plate, so the listener's clock is set to the database's.
const databaseNow = Effect.gen(function* () {
	const client = yield* SqlClient.SqlClient
	const rows = yield* client`select clock_timestamp() as now`
	const [row] = yield* Schema.decodeUnknownEffect(
		Schema.NonEmptyArray(Schema.Struct({ now: Schema.Date })),
	)(rows)

	// A plate stamped within this millisecond still counts as changed before the start.
	return row.now.getTime() + 1
})

// A change made after this is stamped later than the listener's clock.
const afterTheStart = <A, E, R>(change: Effect.Effect<A, E, R>) =>
	Effect.gen(function* () {
		const db = yield* makeWithDefaults()

		yield* db.execute(sql`select pg_sleep(0.05)`)

		return yield* change
	})

const follow = ({
	beforePlateIsRead = Effect.void,
	duringPrint = Effect.void,
	end = [finished],
	file = noFile,
}: Following) =>
	Effect.gen(function* () {
		const context = yield* Effect.context<Database>()
		const between = (change: Effect.Effect<unknown, unknown, Database>) =>
			Stream.fromEffectDrain(change.pipe(Effect.provide(context), Effect.orDie))
		const feed = Stream.fromIterable(preparing).pipe(
			Stream.rechunk(1),
			Stream.concat(between(beforePlateIsRead)),
			Stream.concat(Stream.make(running)),
			Stream.concat(between(duringPrint)),
			Stream.concat(Stream.fromIterable(end)),
		)
		const startedAt = yield* databaseNow

		yield* TestClock.setTime(startedAt).pipe(
			Effect.andThen(followPrinter),
			Effect.provide(
				Layer.mergeAll(
					Layer.succeed(PrinterFeed, { events: feed }),
					Layer.succeed(PrinterFiles, {
						slicedFilaments: () =>
							Effect.map(file, (filaments) => ({ filaments, keptFile: Option.none() })),
						slicedLayers: () =>
							Effect.fail(
								new SliceUnavailable({ kind: "unread", reason: "this test has no G-code" }),
							),
					}),
					PrinterMonitorLive,
					PrinterCommandsInMemory,
					StudioJobsInMemory,
					TrayReadingsLive,
					PrintStartsInMemory,
					PrinterErrorTextsNone,
					TestClock.layer(),
				),
			),
		)
		const jobs = yield* PrintJobRepository

		return yield* jobs.findAll({})
	})

const remainingGrams = listSpools({}).pipe(
	Effect.map((spools) => spools.map((spool) => spool.remainingGrams)),
)

describe.skipIf(Option.isNone(testDatabaseUrl))("grams from the plate, against Postgres", () => {
	// The tests share one database, so they run one at a time.
	layer(TestLive, { excludeTestServices: true, concurrent: false })((it) => {
		it.effect("charges and stores the grams the plate had when the print started", () =>
			Effect.gen(function* () {
				const { plate } = yield* workshop

				const jobs = yield* follow({
					duringPrint: afterTheStart(changePlate({ id: plate.id, ...sliced(27.84) })),
				})

				expect(jobs).toHaveLength(1)
				expect(jobs[0]).toMatchObject({
					needsReview: false,
					gramsEstimate: Option.some("plate"),
					filaments: [{ filamentKey: "petg-white", grams: 53.22 }],
				})
				expect(yield* remainingGrams).toStrictEqual([946.78])
			}),
		)

		it.effect(
			"charges nothing when the plate is sliced again after the start, before it is read",
			() =>
				Effect.gen(function* () {
					const { plate } = yield* workshop

					const jobs = yield* follow({
						beforePlateIsRead: afterTheStart(changePlate({ id: plate.id, ...sliced(27.84) })),
					})

					expect(jobs[0]).toMatchObject({
						needsReview: true,
						gramsEstimate: Option.none(),
						filaments: [],
					})
					expect(yield* remainingGrams).toStrictEqual([1000])
				}),
		)

		it.effect("stores that a stopped print's grams from the file are a share of progress", () =>
			Effect.gen(function* () {
				yield* workshop

				const jobs = yield* follow({
					end: [report({ progress: 40 }), report({ gcodeState: "FAILED" })],
					file: Effect.succeed([{ id: 1, grams: 50, type: "PETG", colour: "#FFFFFF" }]),
				})

				expect(jobs[0]).toMatchObject({
					gramsEstimate: Option.some("progress"),
					filaments: [{ grams: 20 }],
				})
				expect(yield* remainingGrams).toStrictEqual([980])
			}),
		)

		it.effect("marks no estimate on a recorded print and refuses an unknown mark", () =>
			Effect.gen(function* () {
				const { spool } = yield* workshop
				const db = yield* makeWithDefaults()

				const job = yield* recordJob({
					startedAt: "2026-11-29T10:00:00+09:00",
					outcome: "success",
					purpose: "personal",
					filaments: [{ spoolId: spool.id, grams: 10 }],
				})
				const refused = yield* Effect.flip(
					db.execute(sql`update print_job set grams_estimate = 'guess'`),
				)

				expect(job.gramsEstimate).toStrictEqual(Option.none())
				expect(Bun.inspect(refused, { depth: 10 })).toContain("print_job_grams_estimate_check")
			}),
		)
	})
})
