import { readFileSync } from "node:fs"
import { describe, expect, layer } from "@effect/vitest"
import { sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Deferred, Duration, Effect, Fiber, Layer, Option, Schema, Stream } from "effect"
import { SqlClient } from "effect/sql"
import { TestClock } from "effect/testing"
import { AddQueueEntryInput, addQueueEntry } from "../../application/use-case/add-queue-entry"
import { AdjustSpoolInput, adjustSpool } from "../../application/use-case/adjust-spool"
import { applyFittedReport } from "../../application/use-case/apply-fitted-report"
import { retryAction } from "../../application/use-case/change-action"
import { CreateBedInput, createBed } from "../../application/use-case/create-bed"
import { CreateDesignInput, createDesign } from "../../application/use-case/create-design"
import { CreateFilamentInput, createFilament } from "../../application/use-case/create-filament"
import { CreateNozzleInput, createNozzle } from "../../application/use-case/create-nozzle"
import { CreatePlateInput, createPlate } from "../../application/use-case/create-plate"
import { followPrinter } from "../../application/use-case/follow-printer"
import { listActions } from "../../application/use-case/list-actions"
import { listSpools } from "../../application/use-case/list-spools"
import { listStock } from "../../application/use-case/list-stock"
import { LoadSpoolInput, loadSpool } from "../../application/use-case/load-spool"
import { readQueue } from "../../application/use-case/read-queue"
import { readRunSlotLines } from "../../application/use-case/read-run-slot-lines"
import { OUTSIDE_NOTE } from "../../application/use-case/record-print-job"
import {
	RecordSpoolPurchaseInput,
	recordSpoolPurchase,
} from "../../application/use-case/record-spool-purchase"
import { runDueActions } from "../../application/use-case/run-due-actions"
import { saveRunFiles } from "../../application/use-case/save-run-files"
import { SetFittedInput, setFitted } from "../../application/use-case/set-fitted"
import { settlePrints } from "../../application/use-case/settle-prints"
import { updateAlertSettings } from "../../application/use-case/update-alert-settings"
import { UpdatePlateInput, updatePlate } from "../../application/use-case/update-plate"
import { PlateId } from "../../domain/models/plate-id"
import { PrinterEvent, type PrinterStatus } from "../../domain/models/printer-report"
import { QueueEntryId } from "../../domain/models/queue-entry"
import type { SlicedFilament } from "../../domain/models/sliced-filament"
import { SlotLine } from "../../domain/models/slot-line"
import { Grams } from "../../domain/models/values"
import { AlertRepository } from "../../domain/repositories/alert-repository"
import { BedRepository } from "../../domain/repositories/bed-repository"
import { DbError } from "../../domain/repositories/db-error"
import { NozzleRepository } from "../../domain/repositories/nozzle-repository"
import type { PlateRepository } from "../../domain/repositories/plate-repository"
import { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import { RunFileRepository } from "../../domain/repositories/run-file-repository"
import { RunningPrintRepository } from "../../domain/repositories/running-print-repository"
import { SlicedFileRepository } from "../../domain/repositories/sliced-file-repository"
import { SpoolChargeRepository } from "../../domain/repositories/spool-charge-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { AlertChannel } from "../../domain/services/alert-channel"
import { CloudFiles } from "../../domain/services/cloud-files"
import { PrintStartsInMemory } from "../../domain/services/print-starts"
import { PrinterCommandsInMemory } from "../../domain/services/printer-commands"
import { printerErrorTextsOf } from "../../domain/services/printer-error-texts"
import { PrinterFeed } from "../../domain/services/printer-feed"
import { PrinterFiles, SliceUnavailable } from "../../domain/services/printer-files"
import { PrinterMonitorLive } from "../../domain/services/printer-monitor"
import { StudioJobsInMemory } from "../../domain/services/studio-jobs"
import { TrayReadingsLive } from "../../domain/services/tray-readings"
import { withKeptFiles } from "../printer/kept-files"
import { decoded, emptyDatabase, TestLive, testDatabaseUrl } from "./test-database"

const addDesign = decoded(CreateDesignInput, createDesign)
const addFilament = decoded(CreateFilamentInput, createFilament)
const buySpool = decoded(RecordSpoolPurchaseInput, recordSpoolPurchase)
const addPlate = decoded(CreatePlateInput, createPlate)
const changePlate = decoded(UpdatePlateInput, updatePlate)
const load = decoded(LoadSpoolInput, loadSpool)
const adjust = decoded(AdjustSpoolInput, adjustSpool)
const queuePlate = decoded(AddQueueEntryInput, addQueueEntry)
const addNozzle = decoded(CreateNozzleInput, createNozzle)
const addBed = decoded(CreateBedInput, createBed)
const choose = decoded(SetFittedInput, setFitted)

const sliced = (grams: number) => ({
	filaments: [{ filamentKey: "petg-white", grams }],
	slice: { current: true, changed: [] },
})

// The hook-coupon plate, queued once, with its one white spool in ams1-3.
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
	yield* queuePlate({ plateId: plate.id, purpose: "personal", printAnyway: true })

	return { plate, spool }
})

// The owner has chosen a nozzle and a build plate that have no code yet. Another build plate holds the reported plate id, so the choice reads as contradicted until the id is saved on the chosen one too.
const fittedWorkshop = Effect.gen(function* () {
	const { plate } = yield* workshop
	yield* addNozzle({
		key: "chosen",
		name: "Chosen",
		diameterMm: 0.4,
		flow: "standard",
		material: "Hardened steel",
		fits: "left",
	})
	const bed = (key: string, reportedId?: string) =>
		addBed({ key, name: key, bedType: "Textured PEI Plate", reportedId })
	yield* bed("older", "P0101")
	const chosen = yield* bed("chosen")
	yield* bed("later")
	yield* applyFittedReport({
		nozzles: [
			{
				position: "left-nozzle",
				diameterMm: Option.some(0.4),
				type: Option.some("HS01"),
				serial: Option.some("N-1"),
			},
		],
		bedId: Option.some("P0101"),
	})
	yield* choose({ position: "left-nozzle", key: "chosen" })
	yield* choose({ position: "bed", key: "chosen" })
	const nozzles = yield* NozzleRepository
	const [nozzle] = yield* nozzles.findAll()

	return { plate, bedId: chosen.id, nozzleId: nozzle?.id }
})

const savedCodes = Effect.gen(function* () {
	const nozzles = yield* NozzleRepository
	const beds = yield* BedRepository
	const items = [
		...(yield* nozzles.findAll()).map(({ serial }) => ["nozzle", serial] as const),
		...(yield* beds.findAll()).map(({ key, reportedId }) => [key, reportedId] as const),
	]

	return Object.fromEntries(items.map(([key, code]) => [key, Option.getOrNull(code)]))
})

// The grams each recorded print really took from its spools.
const charges = Effect.gen(function* () {
	const jobs = yield* PrintJobRepository
	const repository = yield* SpoolChargeRepository
	const found = yield* Effect.forEach(yield* jobs.findAll({}), ({ id }) =>
		repository.findByPrintJob(id),
	)

	return found.map((charged) => charged.map(({ takenGrams }) => takenGrams))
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

const previousStart = new Date("2025-12-31T00:00:00Z")

// The printer still shows the ids of the print before while the next one is prepared.
const shownThenPreparing = (taskId: string) => [
	connected,
	full({ gcodeState: "FINISH", taskId, startTime: previousStart, progress: 100 }),
	report({ gcodeState: "PREPARE" }),
]

const afterAnother = shownThenPreparing("6")

// The print before had no task id.
const afterUnnamed = shownThenPreparing("0")

const running = report({ gcodeState: "RUNNING" })

// A full report from the X2D with no start time, showing the id of one print.
const shows = (taskId: string, gcodeState: string) =>
	untimed({ gcodeState, taskId, progress: gcodeState === "FINISH" ? 100 : 20 })

const afterUntimed = (...early: ReadonlyArray<PrinterEvent>) => [
	connected,
	shows("6", "FINISH"),
	...early,
	report({ gcodeState: "PREPARE" }),
]

const progressed = report({ progress: 10, trayMapping: [2] })

const noFile = Effect.fail(new SliceUnavailable({ kind: "unread", reason: "no file was found" }))

const fromFile = Effect.succeed([{ id: 1, grams: 50, type: "PETG", colour: "#FFFFFF" }])

type File = Effect.Effect<ReadonlyArray<SlicedFilament>, SliceUnavailable>

const printerFiles = (file: File, texts: Readonly<Record<string, string>> = {}) =>
	Layer.mergeAll(
		Layer.succeed(PrinterFiles, {
			slicedFilaments: () =>
				Effect.map(file, (filaments) => ({ filaments, keptFile: Option.none() })),
			slicedLayers: () =>
				Effect.fail(new SliceUnavailable({ kind: "unread", reason: "this test has no G-code" })),
		}),
		printerErrorTextsOf(texts),
	)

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
	// The files the server reads, in place of the stub that gives file.
	readonly files?: Layer.Layer<
		PrinterFiles,
		never,
		PlateRepository | SlicedFileRepository | RunFileRepository
	>
	readonly texts?: Readonly<Record<string, string>>
	// How long after the database's present the server starts.
	readonly after?: Duration.Input
	// How long passes before each report. Two runs are told apart by the moment each appears.
	readonly apart?: Duration.Input
}

// One life of the server, from its start until the reports run out. Nothing in memory outlives it.
const server = (
	events: ReadonlyArray<PrinterEvent>,
	{ file = noFile, texts = {}, after = 0, apart = 0, files }: Server = {},
) =>
	Effect.gen(function* () {
		const startedAt = (yield* databaseNow) + Duration.toMillis(Duration.fromInputUnsafe(after))
		const feed = Stream.fromIterable(events).pipe(
			Stream.rechunk(1),
			Stream.tap(() => TestClock.adjust(apart)),
		)

		yield* TestClock.setTime(startedAt).pipe(
			Effect.andThen(followPrinter),
			Effect.andThen(runDueActions),
			Effect.provide(
				Layer.mergeAll(
					Layer.succeed(PrinterFeed, { events: feed }),
					files === undefined
						? printerFiles(file, texts)
						: Layer.merge(files, printerErrorTextsOf(texts)),
					PrinterMonitorLive,
					PrinterCommandsInMemory,
					StudioJobsInMemory,
					TrayReadingsLive,
					PrintStartsInMemory,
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

const settleWith = (file: File) =>
	settlePrints({ everyOne: true }).pipe(Effect.provide(printerFiles(file)))

// A print whose end is stored and whose job is still to be recorded.
const endedUnsettled = server([...started(), finished], {
	file: Effect.die("the disk is full"),
})

const recordedOnce = {
	jobs: [{ outcome: "success", filaments: [{ grams: 50 }] }],
	running: [],
	grams: [950],
	queue: [],
}

// Commits as usual, and then reports a failure for the commit that removed the running print.
const answerLost = Effect.gen(function* () {
	const transactor = yield* Transactor
	const running = yield* RunningPrintRepository

	return Transactor.of({
		run: (effect) =>
			transactor
				.run(effect)
				.pipe(
					Effect.tap(() =>
						running
							.findAll()
							.pipe(
								Effect.flatMap((left) =>
									left.length === 0
										? Effect.fail(new DbError({ cause: "the answer was lost" }))
										: Effect.void,
								),
							),
					),
				),
	})
})

// What is stored, with each job cut to plain values. The part of a job id before the second is the id the printer gave.
const outcomes = Effect.map(stored, ({ jobs, running, grams, queue }) => ({
	jobs: jobs
		.map((job) => ({
			outcome: job.outcome,
			namedBy: Option.getOrElse(job.printerJobId, () => "").split("-")[0],
			timed: Option.isSome(job.minutes),
			grams: job.filaments.map((filament) => filament.grams),
		}))
		.toSorted((first, second) => first.outcome.localeCompare(second.outcome)),
	running: running.length,
	grams,
	queue,
}))

const success = (namedBy: string, timed = true) => ({
	outcome: "success",
	namedBy,
	timed,
	grams: [50],
})

const unseenEnd = (namedBy: string) => ({ outcome: "failed", namedBy, timed: false, grams: [] })

const settledOnce = (...jobs: ReadonlyArray<ReturnType<typeof success | typeof unseenEnd>>) => ({
	jobs,
	running: 0,
	grams: [950],
	queue: [],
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
			it.effect("keeps a run's start link, and reads a run stored before runs had one", () =>
				Effect.gen(function* () {
					yield* workshop
					yield* server(started())
					const running = yield* RunningPrintRepository
					const db = yield* makeWithDefaults()
					const [print] = yield* running.findAll()

					if (print === undefined) return yield* Effect.die("no running print was stored")

					expect(print.run.startLink).toStrictEqual(Option.none())

					const link = {
						startId: "start-1",
						queueEntryId: QueueEntryId.make("5d0f6a52-0f3f-4a0e-9d55-2a4a8f6d1c11"),
						plateId: Option.some(PlateId.make("5d0f6a52-0f3f-4a0e-9d55-2a4a8f6d1c12")),
						plateName: "hangers",
					}

					yield* running.update({ ...print.run, startLink: Option.some(link) })
					expect((yield* running.findAll())[0]?.run.startLink).toStrictEqual(Option.some(link))

					yield* db.execute(sql`update running_print set run = run - 'startLink'`)
					expect((yield* running.findAll())[0]?.run.startLink).toStrictEqual(Option.none())
				}),
			)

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

			it.effect("leaves the queue alone when the print ended before its action ran", () =>
				Effect.gen(function* () {
					const { plate } = yield* workshop
					yield* queuePlate({ plateId: plate.id, purpose: "personal", printAnyway: true })

					yield* server([...started(), finished])
					yield* runDueActions

					expect((yield* stored).queue).toStrictEqual(["queued"])
					expect((yield* listActions({})).map((action) => action.state)).toStrictEqual(["too_late"])
				}),
			)

			it.effect("leaves the queue alone when Try again runs an action of an ended print", () =>
				Effect.gen(function* () {
					const { plate } = yield* workshop
					yield* queuePlate({ plateId: plate.id, purpose: "personal", printAnyway: true })
					const db = yield* makeWithDefaults()

					yield* server([...started(), finished])
					yield* db.execute(sql`update action set state = 'gave_up'`)
					const [action] = yield* listActions({})

					if (action === undefined) return yield* Effect.die("no action was saved")

					yield* retryAction({ id: action.id })
					yield* runDueActions

					expect((yield* stored).queue).toStrictEqual(["queued"])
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
				"keeps the plate's grams through several restarts of a printer with no start time",
				() =>
					Effect.gen(function* () {
						yield* workshop

						const first = yield* server([
							...preparing,
							untimed({ layer: 1, totalLayers: 100, progress: 1 }),
						])
						yield* server([connected, untimed({ layer: 20, totalLayers: 100, progress: 20 })], {
							after: "10 minutes",
						})
						yield* server([connected, untimed({ layer: 50, totalLayers: 100, progress: 50 })], {
							after: "20 minutes",
						})
						yield* server([connected, untimed({ layer: 80, totalLayers: 100, progress: 80 })], {
							after: "30 minutes",
						})
						yield* server(
							[connected, untimed({ layer: 95, totalLayers: 100, progress: 95 }), finished],
							{
								after: "40 minutes",
							},
						)
						const state = yield* stored

						expect(state).toMatchObject({
							jobs: [{ startedAt: first, needsReview: false, filaments: [{ grams: 53.22 }] }],
							running: [],
							grams: [946.78],
							queue: [],
						})
					}),
			)

			it.effect(
				"ignores a layer of 0 and a layer count of 0 in the report of a restarted print",
				() =>
					Effect.gen(function* () {
						yield* workshop

						yield* server([...preparing, untimed({ layer: 30, totalLayers: 100, progress: 30 })])
						yield* server(
							[connected, untimed({ layer: 0, totalLayers: 0, progress: 40 }), finished],
							{ after: "30 minutes" },
						)
						const state = yield* stored

						expect(state).toMatchObject({
							jobs: [{ needsReview: false, filaments: [{ grams: 53.22 }] }],
							grams: [946.78],
						})
					}),
			)

			it.effect.each([
				{ identity: "no job id", report: unnamed },
				{
					identity: "another job id",
					report: (status: PrinterStatus) => untimed({ taskId: "8", ...status }),
				},
				{
					identity: "layers going backwards",
					report: (status: PrinterStatus) => untimed({ layer: 5, ...status }),
				},
			])("charges no grams when a restart shows $identity", ({ report: after }) =>
				Effect.gen(function* () {
					yield* workshop

					yield* server([...preparing, untimed({ layer: 30 })])
					yield* server([connected, after({ progress: 60 }), finished], {
						after: "30 minutes",
					})
					const state = yield* stored

					expect(state.jobs.every((job) => job.needsReview && job.filaments.length === 0)).toBe(
						true,
					)
					expect(state.grams).toStrictEqual([1000])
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

			it.effect(
				"times a print that finished while the server was down from the report that shows its end",
				() =>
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
									needsReview: false,
									minutes: Option.some(24 * 60),
									finishedAt: Option.some(expect.any(Date)),
									filaments: [{ grams: 50 }],
								},
							],
							running: [],
							queue: [],
						})
						expect(note(state.jobs[0])).not.toContain("its end time is unknown")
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
								needsReview: false,
								minutes: Option.some(0),
								gramsEstimate: Option.some("progress"),
								filaments: [{ grams: 20 }],
							},
						],
						running: [],
						queue: ["queued"],
					})
				}),
			)

			describe("the reason a print failed", () => {
				const shift = { attr: 0x05008000, code: 0x00020099 }
				const texts = { "0500800000020099": "AI detected potential print shift or collapse." }
				const settleWithTexts = settlePrints({ everyOne: true }).pipe(
					Effect.provide(printerFiles(fromFile, texts)),
				)
				const reasonOf = (events: ReadonlyArray<PrinterEvent>) =>
					Effect.gen(function* () {
						yield* workshop
						yield* server(events, { file: fromFile, texts })
						yield* settleWithTexts

						return (yield* stored).jobs.map((job) => job.failureReason)
					})

				const shiftReason = "AI detected potential print shift or collapse. (0500-8000-0002-0099)"

				it.effect.each([
					{
						case: "is the printer's sentence and code when the print failed on a fault",
						end: [
							full({ gcodeState: "RUNNING", layer: 350, hms: [shift] }),
							full({ gcodeState: "FAILED", layer: 350, hms: [shift], progress: 40 }),
						],
						reason: Option.some(shiftReason),
					},
					{
						case: "still holds the fault when the end report no longer lists it",
						end: [
							full({ gcodeState: "RUNNING", hms: [shift] }),
							full({ gcodeState: "FAILED", hms: [], progress: 40 }),
						],
						reason: Option.some(shiftReason),
					},
					{
						case: "is the code alone when Bambu's table has no sentence",
						end: [full({ gcodeState: "FAILED", printError: 0x07008001, progress: 40 })],
						reason: Option.some("Printer code 0700-8001"),
					},
					{
						case: "says the owner cancelled a print that ended on a cancel code",
						end: [full({ gcodeState: "FAILED", printError: 0x0300400c, progress: 40 })],
						reason: Option.some("Cancelled by the owner"),
					},
					{
						case: "stays empty for a failure with no fault",
						end: [full({ gcodeState: "FAILED", progress: 40 })],
						reason: Option.none(),
					},
					{
						case: "stays empty for a print that finished",
						end: [full({ gcodeState: "RUNNING", hms: [shift] }), finished],
						reason: Option.none(),
					},
				])("$case", ({ end, reason }) =>
					Effect.gen(function* () {
						expect(yield* reasonOf([...started(), ...end])).toEqual([reason])
					}),
				)
			})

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

			it.effect("announces a print once over restarts, with the grams its job recorded", () =>
				Effect.gen(function* () {
					yield* workshop
					const alerts = yield* AlertRepository
					const announcing = Effect.provideService(AlertChannel, {
						publicKey: Option.some("public-key"),
						send: () => Effect.void,
					})

					yield* announcing(
						server([...started(), finished], { file: Effect.die("the disk is full") }),
					)

					expect(yield* alerts.findLatest(10)).toMatchObject([
						{ subject: { outcome: "success", recorded: Option.none() } },
					])

					yield* announcing(server([connected], { file: fromFile }))
					yield* announcing(
						server([connected, full({ gcodeState: "FINISH", progress: 100 })], {
							file: fromFile,
						}),
					)

					const [job] = (yield* stored).jobs

					expect(yield* alerts.findLatest(10)).toMatchObject([
						{
							subject: {
								recorded: Option.some({ printJobId: job?.id, grams: Option.some(50) }),
							},
						},
					])
				}),
			)

			it.effect.each([
				{ name: "stays quiet while the alert is off", on: false, expected: 0 },
				{ name: "warns once the owner switches the alert on", on: true, expected: 1 },
			])(
				"$name when a print starts on a spool holding less than the plate needs",
				({ on, expected }) =>
					Effect.gen(function* () {
						const { spool } = yield* workshop
						const alerts = yield* AlertRepository
						const announcing = Effect.provideService(AlertChannel, {
							publicKey: Option.some("public-key"),
							send: () => Effect.void,
						})

						yield* adjust({ id: spool.id, remainingGrams: 20 })

						if (on) yield* updateAlertSettings({ filamentShort: true })

						yield* announcing(server(started()))

						const found = yield* alerts.findLatest(10)

						expect(found).toHaveLength(expected)

						if (on) {
							expect(found[0]?.subject).toMatchObject({
								_tag: "FilamentShort",
								lines: ["ams1-3, PETG white: 20 g left, 53.2 g needed"],
							})
						}

						yield* updateAlertSettings({ filamentShort: false })
					}),
			)

			it.effect("tries a print again after a restart when recording it failed", () =>
				Effect.gen(function* () {
					yield* workshop

					yield* server([...started(), finished], { file: Effect.die("the disk is full") })

					expect(yield* stored).toMatchObject({
						jobs: [],
						running: [{ attempts: 1 }],
						queue: ["queued"],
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

			it.effect.each([
				{
					when: "linked its codes before the restart, and links no later choice after it",
					before: [full({ layer: 1 })],
					chosenWhileDown: "later",
					after: full({ layer: 2, progress: 60 }),
					linked: true,
				},
				{
					when: "reached its first layer after a restart that proved it the same print",
					before: [],
					chosenWhileDown: "chosen",
					after: full({ layer: 1, progress: 60 }),
					linked: true,
				},
				{
					when: "linked its codes before a restart that could not prove it the same print",
					before: [full({ layer: 1 })],
					chosenWhileDown: "later",
					after: untimed({ layer: 2, progress: 60 }),
					linked: true,
				},
				{
					when: "reached its first layer after a restart that could not prove it the same print",
					before: [],
					chosenWhileDown: "chosen",
					after: untimed({ layer: 1, progress: 60 }),
					linked: false,
				},
			])("settles with charges, nozzles and plate when a print $when", (restart) =>
				Effect.gen(function* () {
					const { plate, bedId, nozzleId } = yield* fittedWorkshop

					yield* server([...started(), ...restart.before])
					yield* choose({ position: "bed", key: restart.chosenWhileDown })
					yield* server([connected, restart.after, finished], { file: fromFile })
					const state = yield* stored

					expect(state).toMatchObject({
						jobs: [
							{
								outcome: "success",
								plateId: Option.some(plate.id),
								leftNozzleId: Option.fromUndefinedOr(nozzleId),
								bedId: restart.linked ? Option.some(bedId) : Option.none(),
								filaments: [{ grams: 50 }],
							},
						],
						running: [],
						grams: [950],
						queue: [],
					})
					expect(yield* charges).toStrictEqual([[50]])
					expect(yield* savedCodes).toStrictEqual({
						nozzle: restart.linked ? "N-1" : null,
						older: "P0101",
						chosen: restart.linked ? "P0101" : null,
						later: null,
					})
				}),
			)

			it.effect("saves no code when the stored print cannot take the setup that goes with it", () =>
				Effect.gen(function* () {
					yield* fittedWorkshop
					const running = yield* RunningPrintRepository

					yield* server([...started(), full({ layer: 1 })]).pipe(
						Effect.provideService(RunningPrintRepository, {
							...running,
							saveFirstLayer: () => Effect.fail(new DbError({ cause: "the print was not saved" })),
						}),
					)

					expect(yield* savedCodes).toMatchObject({ nozzle: null, chosen: null })
				}),
			)

			it.effect("records one job and one set of charges when two servers settle one end", () =>
				Effect.gen(function* () {
					yield* workshop
					yield* endedUnsettled
					const bothAsked = yield* Deferred.make<void>()
					let asked = 0
					// Neither server stores the job before both have read the stored end.
					const together = Effect.suspend(() => {
						asked += 1

						return asked === 2 ? Deferred.succeed(bothAsked, undefined) : Effect.void
					}).pipe(Effect.andThen(Deferred.await(bothAsked)), Effect.andThen(fromFile))

					yield* Effect.all([settleWith(together), settleWith(together)], {
						concurrency: "unbounded",
					})

					expect(asked).toBe(2)
					expect(yield* stored).toMatchObject(recordedOnce)
					expect(yield* charges).toStrictEqual([[50]])
				}),
			)

			it.effect("records one job and one set of charges when a commit's answer is lost", () =>
				Effect.gen(function* () {
					yield* workshop
					yield* endedUnsettled
					const running = yield* RunningPrintRepository
					const [print] = yield* running.findAll()
					const ended = Option.fromUndefinedOr(print).pipe(Option.flatMap((held) => held.ended))

					yield* settleWith(fromFile).pipe(Effect.provideServiceEffect(Transactor, answerLost))

					expect(yield* stored).toMatchObject(recordedOnce)

					// A server that never heard that its end was stored stores the end again.
					yield* running.saveEnd(
						Option.getOrThrow(Option.fromUndefinedOr(print)),
						Option.getOrThrow(ended),
					)
					expect((yield* stored).running).toHaveLength(1)
					yield* settleWith(fromFile)

					expect(yield* stored).toMatchObject(recordedOnce)
					expect(yield* charges).toStrictEqual([[50]])
				}),
			)

			const named = report({ taskId: "7" })
			const startTimed = report({ startTime: new Date() })

			it.effect.each([
				{ when: "once it is running", events: [running, named] },
				{ when: "while it is preparing", events: [named, running] },
				{ when: "before a full report", events: [running, named, full({ progress: 20 })] },
				{ when: "after its start time", events: [running, startTimed, named] },
			])("records one print whose task id arrives $when", ({ events }) =>
				Effect.gen(function* () {
					yield* workshop

					yield* server([...afterAnother, ...events, progressed, finished], { file: fromFile })

					expect(yield* outcomes).toStrictEqual(settledOnce(success("7")))
				}),
			)

			it.effect.each([
				{ when: "once it is running", events: [running, startTimed] },
				{ when: "while it is preparing", events: [startTimed, running] },
			])("records one print whose start time arrives $when", ({ events }) =>
				Effect.gen(function* () {
					yield* workshop

					yield* server([...afterAnother, ...events, progressed, finished], { file: fromFile })

					expect(yield* outcomes).toStrictEqual(settledOnce(success("print")))
				}),
			)

			it.effect.each([
				{
					case: "records one print whose task id arrives after a restart while preparing",
					before: afterAnother,
					settled: settledOnce(success("7")),
				},
				{
					case: "names a stored print by the task id that arrives after a restart",
					before: [...afterUnnamed, running, report({ startTime: printerStart })],
					settled: settledOnce(success("7")),
				},
				// The stored print has no id of the printer, so nothing says that the print shown after the restart is the same one.
				{
					case: "keeps a stored print with no id apart from the one a restart shows",
					before: [...afterUnnamed, running],
					settled: settledOnce(unseenEnd("print"), success("7")),
				},
				// The stored print holds the earlier print's id, because its own had not arrived. Another id is another print, and the start time it held does not time the second record.
				{
					case: "keeps a stored print apart when a restart shows another id than it holds",
					before: [...afterAnother, running, report({ startTime: printerStart })],
					settled: settledOnce(unseenEnd("print"), success("7", false)),
				},
			])("$case", ({ before, settled }) =>
				Effect.gen(function* () {
					yield* workshop

					yield* server(before)
					yield* server([connected, full({ progress: 20 }), finished], { file: fromFile })

					expect(yield* outcomes).toStrictEqual(settled)
				}),
			)

			it.effect("records the print that a report without a state puts in place of another", () =>
				Effect.gen(function* () {
					yield* workshop

					yield* server(
						[...started({ taskId: "6" }), report({ taskId: "7", progress: 2 }), finished],
						{ file: fromFile, apart: "1 second" },
					)

					// The server did not see the second print start, so it has no minutes.
					expect(yield* outcomes).toStrictEqual(settledOnce(unseenEnd("6"), success("7", false)))
				}),
			)

			// Only an id the run holds as Confirmed lets the finish shown after the restart time the print.
			const reprints = [
				{
					when: "a reprint with the same id",
					id: "6",
					namedBy: "print",
					early: [],
					timedByFinish: false,
				},
				{
					when: "an id sent just before it prepares",
					id: "7",
					namedBy: "7",
					early: [report({ taskId: "7" })],
					timedByFinish: true,
				},
			]

			it.effect.each(reprints)(
				"records $when once, from the finish shown after a restart",
				({ id, namedBy, early, timedByFinish }) =>
					Effect.gen(function* () {
						yield* workshop

						yield* server([...afterUntimed(...early), running, progressed])
						yield* server([connected, shows(id, "FINISH")], { file: fromFile })
						yield* server([connected, shows(id, "FINISH")], { file: fromFile })

						expect(yield* outcomes).toStrictEqual(settledOnce(success(namedBy, timedByFinish)))
					}),
			)

			it.effect.each(reprints)(
				"records $when once, with its minutes, when a restart finds it running",
				({ id, namedBy, early }) =>
					Effect.gen(function* () {
						yield* workshop

						yield* server([...afterUntimed(...early), running, progressed], { apart: "1 minute" })
						yield* server([connected, shows(id, "RUNNING"), finished], {
							file: fromFile,
							apart: "1 minute",
						})

						expect(yield* outcomes).toStrictEqual(settledOnce(success(namedBy)))
					}),
			)

			it.effect.each([
				{ when: "the printer shows the old one as it prepares", start: afterUntimed() },
				{ when: "the server restarts while it prepares", start: [connected] },
			])("records one print under the id that arrives once it runs, when $when", ({ start }) =>
				Effect.gen(function* () {
					yield* workshop

					yield* server(
						[
							...start,
							shows("6", "PREPARE"),
							running,
							report({ taskId: "7" }),
							progressed,
							finished,
						],
						{ file: fromFile, apart: "1 minute" },
					)

					expect(yield* outcomes).toStrictEqual(settledOnce(success("7")))
				}),
			)

			it.effect("records nothing for an earlier finish shown before the next print ran", () =>
				Effect.gen(function* () {
					yield* workshop

					yield* server([...afterUntimed(), connected, shows("6", "FINISH")], { file: fromFile })

					expect(yield* stored).toMatchObject({ jobs: [], running: [], grams: [1000] })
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

const outsidePrint = new Uint8Array(
	readFileSync(new URL("../printer/fixtures/outside-print.gcode.3mf", import.meta.url)),
)

const outsideName = "Elegoo spool adapter"

// Bambu Handy sends the printer a signed cloud link, and the printer echoes the request.
const outsideStarted = [
	connected,
	report({ gcodeState: "IDLE" }),
	PrinterEvent.PrintRequested({
		fileUrl: "https://cloud.example/spool-adapter.gcode.3mf?signature=SECRET",
	}),
	report({ gcodeState: "PREPARE" }),
	full({ subtaskName: outsideName }),
]

const outsideFinished = [connected, full({ subtaskName: outsideName, progress: 60 }), finished]

const savingFrom = (bytes: Uint8Array) =>
	saveRunFiles.pipe(
		Effect.provide(Layer.succeed(CloudFiles, { fetch: () => Effect.succeed(bytes) })),
	)

// The printer cannot give its copy, so only the saved file or a plate's kept copy can.
const keptFiles = withKeptFiles.pipe(
	Layer.provide(
		Layer.succeed(PrinterFiles, {
			slicedFilaments: () => noFile,
			slicedLayers: () => noFile,
		}),
	),
)

describe.skipIf(Option.isNone(testDatabaseUrl))(
	"a print started outside spooled, against Postgres",
	() => {
		layer(TestLive, { excludeTestServices: true, concurrent: false })((it) => {
			it.effect("shows the saved file on the card, then charges its grams and flags the job", () =>
				Effect.gen(function* () {
					const { spool } = yield* workshop
					const alerts = yield* AlertRepository
					const running = yield* RunningPrintRepository
					const runFiles = yield* RunFileRepository
					const sliced = yield* SlicedFileRepository
					const jobs = yield* PrintJobRepository

					yield* updateAlertSettings({ filamentShort: true })
					yield* server(outsideStarted)
					yield* savingFrom(outsidePrint)

					const [print] = yield* running.findAll()

					if (print === undefined) return yield* Effect.die("no running print was stored")

					expect(print.run.plate).toStrictEqual(
						Option.some({
							_tag: "Distrusted",
							reason: `no plate is recorded under the name "${outsideName}"`,
							unknownPlate: true,
						}),
					)
					expect(yield* readRunSlotLines(print.run)).toEqual([
						SlotLine.cases.Outside.make({
							filaments: [{ type: "PETG", colour: "#000000FF", grams: Grams.make(4.63) }],
							minutes: Option.some(19),
							file: "not-from-plate",
						}),
					])
					expect(
						(yield* alerts.findLatest(10)).filter(
							({ subject }) => subject._tag === "FilamentShort",
						),
					).toEqual([])

					yield* server(outsideFinished, { files: keptFiles })

					const [job] = yield* jobs.findAll({})
					const saved = yield* runFiles.find(print.run.firstSeenAt)

					if (job === undefined) return yield* Effect.die("no print job was recorded")

					expect(job.filaments.map(({ spoolId, grams }) => ({ spoolId, grams }))).toEqual([
						{ spoolId: spool.id, grams: 4.63 },
					])
					expect(job.needsReview).toBe(true)
					expect(note(job).endsWith(OUTSIDE_NOTE)).toBe(true)
					expect(Option.map(yield* sliced.findForJob(job.id), ({ id }) => id)).toStrictEqual(
						Option.flatMap(saved, ({ slicedFileId }) => slicedFileId),
					)

					yield* updateAlertSettings({ filamentShort: false })
				}),
			)

			it.effect("flags an outside job that has no saved file too", () =>
				Effect.gen(function* () {
					yield* workshop

					yield* server(outsideStarted)
					yield* server(outsideFinished, { files: keptFiles })

					const [job] = yield* (yield* PrintJobRepository).findAll({})

					expect(job?.needsReview).toBe(true)
					expect(note(job).endsWith(OUTSIDE_NOTE)).toBe(true)
				}),
			)

			it.effect("reads a run and an end stored before runs named their file and plate", () =>
				Effect.gen(function* () {
					yield* workshop
					const db = yield* makeWithDefaults()
					const running = yield* RunningPrintRepository

					yield* server(outsideStarted)
					yield* server(outsideFinished, { file: Effect.die("the disk is full") })
					yield* db.execute(
						sql`update running_print set run = run #- '{plate,unknownPlate}', ended = ended #- '{end,print,file,runFirstSeenAt}' #- '{end,print,plate,unknownPlate}'`,
					)

					const [print] = yield* running.findAll()
					const end = Option.map(print?.ended ?? Option.none(), ({ end }) => end)

					expect(
						Option.map(print?.run.plate ?? Option.none(), (plate) => "unknownPlate" in plate),
					).toStrictEqual(Option.some(false))
					expect(end).toMatchObject(
						Option.some({ _tag: "Seen", print: { file: { runFirstSeenAt: Option.none() } } }),
					)
				}),
			)
		})
	},
)
