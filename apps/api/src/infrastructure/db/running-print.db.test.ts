import { describe, expect, layer } from "@effect/vitest"
import { sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Deferred, Duration, Effect, Fiber, Layer, Option, Schema, Stream } from "effect"
import { SqlClient } from "effect/sql"
import { TestClock } from "effect/testing"
import { AddQueueEntryInput, addQueueEntry } from "../../application/use-case/add-queue-entry"
import { CreateDesignInput, createDesign } from "../../application/use-case/create-design"
import { CreateFilamentInput, createFilament } from "../../application/use-case/create-filament"
import { CreatePlateInput, createPlate } from "../../application/use-case/create-plate"
import { followPrinter } from "../../application/use-case/follow-printer"
import { listSpools } from "../../application/use-case/list-spools"
import { listStock } from "../../application/use-case/list-stock"
import { LoadSpoolInput, loadSpool } from "../../application/use-case/load-spool"
import { readQueue } from "../../application/use-case/read-queue"
import {
	RecordSpoolPurchaseInput,
	recordSpoolPurchase,
} from "../../application/use-case/record-spool-purchase"
import { settlePrints } from "../../application/use-case/settle-prints"
import { UpdatePlateInput, updatePlate } from "../../application/use-case/update-plate"
import { PrinterEvent, type PrinterStatus } from "../../domain/models/printer-report"
import type { SlicedFilament } from "../../domain/models/sliced-filament"
import { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import { RunningPrintRepository } from "../../domain/repositories/running-print-repository"
import { PrinterFeed } from "../../domain/services/printer-feed"
import { PrinterFiles, SliceUnavailable } from "../../domain/services/printer-files"
import { PrinterMonitorLive } from "../../domain/services/printer-monitor"
import { decoded, emptyDatabase, TestLive, testDatabaseUrl } from "./test-database"

const addDesign = decoded(CreateDesignInput, createDesign)
const addFilament = decoded(CreateFilamentInput, createFilament)
const buySpool = decoded(RecordSpoolPurchaseInput, recordSpoolPurchase)
const addPlate = decoded(CreatePlateInput, createPlate)
const changePlate = decoded(UpdatePlateInput, updatePlate)
const load = decoded(LoadSpoolInput, loadSpool)
const queuePlate = decoded(AddQueueEntryInput, addQueueEntry)

const sliced = (grams: number) => ({
	filaments: [{ filamentKey: "petg-white", grams }],
	slice: { current: true, changed: [] },
})

// The hook-coupon plate, queued once, with its one white spool in ams1-3.
const workshop = Effect.gen(function* () {
	yield* emptyDatabase
	yield* addDesign({ slug: "banto-mount", name: "Banto mount" })
	yield* addFilament({ key: "petg-white", name: "PETG white", brand: "ELEGOO", material: "PETG" })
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
	yield* queuePlate({ plateId: plate.id, purpose: "personal", printAnyway: true })

	return { plate }
})

// The printer's own clock, which the identity of a print compares only with itself.
const printerStart = new Date("2026-01-01T00:00:00Z")

const report = (status: PrinterStatus) => PrinterEvent.Reported({ status })

// A report with every field, as the printer answers a request for one. Tray code 2 is the slot ams1-3.
const fields = (status: PrinterStatus): PrinterStatus => ({
	full: true,
	gcodeState: "RUNNING",
	subtaskName: "hook-coupon",
	taskId: "7",
	startTime: printerStart,
	trayMapping: [2],
	progress: 10,
	...status,
})

const full = (status: PrinterStatus = {}) => report(fields(status))

// A full report from a printer that gives no start time.
const untimed = (status: PrinterStatus = {}) => {
	const { startTime, ...rest } = fields(status)

	return report(rest)
}

// A full report from a printer that gives no task id and no start time.
const unnamed = (status: PrinterStatus = {}) => {
	const { taskId, startTime, ...rest } = fields(status)

	return report(rest)
}

const connected = PrinterEvent.Connected()

const preparing = [connected, report({ gcodeState: "IDLE" }), report({ gcodeState: "PREPARE" })]

const started = (status: PrinterStatus = {}) => [...preparing, full(status)]

const finished = report({ gcodeState: "FINISH", progress: 100 })

const noFile = Effect.fail(new SliceUnavailable({ kind: "unread", reason: "no file was found" }))

const fromFile = Effect.succeed([{ id: 1, grams: 50, type: "PETG", colour: "#FFFFFF" }])

type File = Effect.Effect<ReadonlyArray<SlicedFilament>, SliceUnavailable>

const printerFiles = (file: File) => Layer.succeed(PrinterFiles, { slicedFilaments: () => file })

// The database stamps each change of a plate, so a server's clock is set from the database's.
const databaseNow = Effect.gen(function* () {
	const client = yield* SqlClient.SqlClient
	const rows = yield* client`select clock_timestamp() as now`
	const [row] = yield* Schema.decodeUnknownEffect(
		Schema.NonEmptyArray(Schema.Struct({ now: Schema.Date })),
	)(rows)

	// A plate stamped within this millisecond still counts as changed before the start.
	return row.now.getTime() + 1
})

// A change made after this is stamped later than the first server's clock.
const resliced = (plateId: string) =>
	Effect.gen(function* () {
		const db = yield* makeWithDefaults()

		yield* db.execute(sql`select pg_sleep(0.05)`)
		yield* changePlate({ id: plateId, ...sliced(27.84) })
	})

type Server = {
	readonly file?: File
	// How long after the database's present the server starts.
	readonly after?: Duration.Input
}

// One life of the server, from its start until the reports run out. Nothing in memory outlives it.
const server = (events: ReadonlyArray<PrinterEvent>, { file = noFile, after = 0 }: Server = {}) =>
	Effect.gen(function* () {
		const startedAt = (yield* databaseNow) + Duration.toMillis(Duration.fromInputUnsafe(after))
		const feed = Stream.fromIterable(events).pipe(Stream.rechunk(1))

		yield* TestClock.setTime(startedAt).pipe(
			Effect.andThen(followPrinter),
			Effect.provide(
				Layer.mergeAll(
					Layer.succeed(PrinterFeed, { events: feed }),
					printerFiles(file),
					PrinterMonitorLive,
					TestClock.layer(),
				),
			),
		)

		return new Date(startedAt)
	})

const stored = Effect.gen(function* () {
	const jobs = yield* PrintJobRepository
	const running = yield* RunningPrintRepository
	const spools = yield* listSpools({})
	const queue = yield* readQueue

	return {
		jobs: yield* jobs.findAll({}),
		running: yield* running.findAll(),
		grams: spools.map((spool) => spool.remainingGrams),
		queue: queue.map((entry) => entry.status),
	}
})

const note = (job: { readonly reviewNote: Option.Option<string> } | undefined) =>
	Option.getOrElse(job?.reviewNote ?? Option.none(), () => "")

const lost = {
	outcome: "failed",
	needsReview: true,
	minutes: Option.none(),
	finishedAt: Option.none(),
	filaments: [],
}

describe.skipIf(Option.isNone(testDatabaseUrl))(
	"a restart during a print, against Postgres",
	() => {
		// The tests share one database, so they run one at a time.
		layer(TestLive, { excludeTestServices: true, concurrent: false })((it) => {
			it.effect("shows a running print in no list, stock or spool", () =>
				Effect.gen(function* () {
					yield* workshop

					yield* server(started())
					const state = yield* stored

					expect(state).toMatchObject({ jobs: [], grams: [1000], queue: ["printing"] })
					expect(yield* listStock({})).toStrictEqual([])
					expect(state.running).toMatchObject([
						{ queueStarted: true, ended: Option.none(), run: { progress: Option.some(10) } },
					])
				}),
			)

			it.effect("records once a print that was still preparing when the server stopped", () =>
				Effect.gen(function* () {
					yield* workshop

					yield* server(preparing)
					expect((yield* stored).running).toStrictEqual([])
					yield* server([connected, full(), finished], { file: fromFile })

					expect(yield* stored).toMatchObject({
						jobs: [{ outcome: "success", filaments: [{ grams: 50 }] }],
						running: [],
						queue: [],
					})
				}),
			)

			it.effect("keeps the start, the minutes and the plate's grams across a restart", () =>
				Effect.gen(function* () {
					const { plate } = yield* workshop

					const first = yield* server(started())
					yield* resliced(plate.id)
					yield* server([connected, full({ progress: 60 }), finished], { after: "90 minutes" })
					const state = yield* stored

					expect(state).toMatchObject({
						jobs: [
							{
								outcome: "success",
								startedAt: first,
								needsReview: false,
								gramsEstimate: Option.some("plate"),
								filaments: [{ grams: 53.22 }],
							},
						],
						running: [],
						grams: [946.78],
						queue: [],
					})
					expect(Option.getOrThrow(state.jobs[0]?.minutes ?? Option.none())).toBeGreaterThanOrEqual(
						90,
					)
				}),
			)

			it.effect(
				"keeps the start but not the plate's grams when the printer gave no start time",
				() =>
					Effect.gen(function* () {
						yield* workshop

						const first = yield* server([...preparing, untimed()])
						yield* server([connected, untimed({ progress: 60 }), finished], {
							after: "30 minutes",
						})
						const state = yield* stored

						expect(state).toMatchObject({
							jobs: [{ startedAt: first, needsReview: true, filaments: [] }],
							running: [],
							grams: [1000],
							queue: [],
						})
						expect(Option.isSome(state.jobs[0]?.minutes ?? Option.none())).toBe(true)
						expect(note(state.jobs[0])).toContain("do not prove that this is the same print")
					}),
			)

			it.effect("resumes a print that was paused when the server stopped", () =>
				Effect.gen(function* () {
					yield* workshop

					yield* server([...started(), full({ gcodeState: "PAUSE", progress: 20 })])
					yield* server([
						connected,
						full({ gcodeState: "PAUSE", progress: 20 }),
						full({ progress: 30 }),
						finished,
					])

					expect(yield* stored).toMatchObject({
						jobs: [{ outcome: "success", filaments: [{ grams: 53.22 }] }],
						running: [],
						queue: [],
					})
				}),
			)

			it.effect("gives a print that finished while the server was down no minutes", () =>
				Effect.gen(function* () {
					yield* workshop

					yield* server(started())
					yield* server([connected, full({ gcodeState: "FINISH", progress: 100 })], {
						file: fromFile,
						after: "1 day",
					})
					const state = yield* stored

					expect(state).toMatchObject({
						jobs: [
							{
								outcome: "success",
								needsReview: true,
								minutes: Option.none(),
								finishedAt: Option.none(),
								filaments: [{ grams: 50 }],
							},
						],
						running: [],
						queue: [],
					})
					expect(note(state.jobs[0])).toContain("its end time is unknown")
				}),
			)

			it.effect.each([
				{ end: "failed", status: {}, outcome: "failed" },
				{ end: "was cancelled", status: { printError: 0x0300400c }, outcome: "cancelled" },
			])("charges the share of progress of a print that $end while the server was down", (down) =>
				Effect.gen(function* () {
					yield* workshop

					yield* server(started({ progress: 40 }))
					yield* server([connected, full({ ...down.status, gcodeState: "FAILED", progress: 40 })], {
						file: fromFile,
					})

					expect(yield* stored).toMatchObject({
						jobs: [
							{
								outcome: down.outcome,
								needsReview: true,
								minutes: Option.none(),
								gramsEstimate: Option.some("progress"),
								filaments: [{ grams: 20 }],
							},
						],
						running: [],
						queue: ["queued"],
					})
				}),
			)

			it.effect("flags a print the idle printer no longer shows, and leaves its queue entry", () =>
				Effect.gen(function* () {
					yield* workshop

					yield* server(started())
					yield* server([connected, full({ gcodeState: "IDLE" })], { file: fromFile })
					const state = yield* stored

					expect(state).toMatchObject({
						jobs: [lost],
						running: [],
						grams: [1000],
						queue: ["printing"],
					})
					expect(note(state.jobs[0])).toContain("spooled did not see this print end")
				}),
			)

			it.effect.each([
				{ identity: "another job", first: full(), next: { taskId: "8", startTime: new Date() } },
				{ identity: "no job id and no start time", first: unnamed(), next: undefined },
			])("keeps two prints apart when the printer shows $identity on return", ({ first, next }) =>
				Effect.gen(function* () {
					yield* workshop
					const shown = (status: PrinterStatus) =>
						next === undefined ? unnamed(status) : full({ ...next, ...status })

					yield* server([...preparing, first])
					yield* server([connected, shown({ progress: 15 })], { after: "1 hour" })
					const returned = yield* stored

					expect(returned.jobs).toMatchObject([lost])
					expect(returned.running).toHaveLength(1)
					expect(returned.queue).toStrictEqual(["printing"])
				}),
			)

			it.effect("records the print that replaced a lost one", () =>
				Effect.gen(function* () {
					yield* workshop
					const next = { taskId: "8", startTime: new Date() }

					yield* server(started())
					yield* server(
						[connected, full({ ...next, progress: 15 }), report({ gcodeState: "FINISH" })],
						{ file: fromFile, after: "1 hour" },
					)
					const state = yield* stored

					expect(state.jobs).toHaveLength(2)
					expect(state.jobs).toEqual(
						expect.arrayContaining([
							expect.objectContaining({ outcome: "failed", filaments: [] }),
							expect.objectContaining({ outcome: "success" }),
						]),
					)
					expect(state).toMatchObject({ running: [], grams: [950], queue: [] })
				}),
			)

			it.effect("records a print once when the server stops while it is being settled", () =>
				Effect.gen(function* () {
					yield* workshop
					const asked = yield* Deferred.make<void>()
					const hangs = Deferred.succeed(asked, undefined).pipe(Effect.andThen(Effect.never))

					const stopped = yield* Effect.forkChild(server([...started(), finished], { file: hangs }))
					yield* Deferred.await(asked)
					yield* Fiber.interrupt(stopped)

					expect(yield* stored).toMatchObject({
						jobs: [],
						running: [{ attempts: 0, ended: Option.some({ end: { _tag: "Seen" } }) }],
					})

					yield* server([connected], { file: fromFile })
					// The printer repeats the end to every new connection.
					yield* server([connected, full({ gcodeState: "FINISH", progress: 100 })], {
						file: fromFile,
					})

					expect(yield* stored).toMatchObject({
						jobs: [{ outcome: "success", filaments: [{ grams: 50 }] }],
						running: [],
						grams: [950],
						queue: [],
					})
				}),
			)

			it.effect("tries a print again after a restart when recording it failed", () =>
				Effect.gen(function* () {
					yield* workshop

					yield* server([...started(), finished], { file: Effect.die("the disk is full") })

					expect(yield* stored).toMatchObject({
						jobs: [],
						running: [{ attempts: 1 }],
						queue: ["printing"],
					})

					yield* server([connected], { file: fromFile })

					expect(yield* stored).toMatchObject({
						jobs: [{ filaments: [{ grams: 50 }] }],
						running: [],
						queue: [],
					})
				}),
			)

			it.effect("flags a print for review when the retries run out", () =>
				Effect.gen(function* () {
					yield* workshop
					const broken = printerFiles(Effect.die("the file cannot be parsed"))
					const settle = settlePrints({ everyOne: false }).pipe(Effect.provide(broken))

					yield* server([...started(), finished], { file: Effect.die("the file cannot be parsed") })
					// Each later call is a day on, so its attempt is due.
					const days = Array.from({ length: 8 }, (_, day) => day + 1)
					const startedAt = yield* databaseNow
					const settleOn = (day: number) =>
						TestClock.setTime(startedAt + day * 86_400_000).pipe(
							Effect.andThen(settle),
							Effect.provide(TestClock.layer()),
						)

					yield* Effect.forEach(days, settleOn, { discard: true })

					expect(yield* stored).toMatchObject({ jobs: [], running: [{ attempts: 9 }] })

					yield* settleOn(9)
					const state = yield* stored

					expect(state).toMatchObject({
						jobs: [{ outcome: "success", needsReview: true, filaments: [] }],
						running: [],
						grams: [1000],
						queue: [],
					})
					expect(note(state.jobs[0])).toContain("the file cannot be parsed")
				}),
			)

			// The server before this feature held the print in memory only, and had already moved its queue entry.
			it.effect("records once a print that started before prints were stored", () =>
				Effect.gen(function* () {
					yield* workshop

					yield* server([connected, full({ progress: 50 })])
					yield* server([connected, full({ progress: 70 }), finished], { file: fromFile })
					yield* server([connected, full({ gcodeState: "FINISH", progress: 100 })], {
						file: fromFile,
					})

					expect(yield* stored).toMatchObject({
						jobs: [{ outcome: "success", filaments: [{ grams: 50 }] }],
						running: [],
						grams: [950],
						queue: [],
					})
				}),
			)
		})
	},
)
