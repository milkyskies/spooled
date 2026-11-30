import { PgClient } from "@effect/sql-pg"
import { describe, expect, layer } from "@effect/vitest"
import { sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { migrate } from "drizzle-orm/effect-postgres/migrator"
import { Array as Arr, Effect, Layer, Option, Redacted, Schema } from "effect"
import { AddQueueEntryInput, addQueueEntry } from "../../application/use-case/add-queue-entry"
import { completeTask } from "../../application/use-case/complete-task"
import { CreateBedInput, createBed } from "../../application/use-case/create-bed"
import { CreateDesignInput, createDesign } from "../../application/use-case/create-design"
import { CreateFilamentInput, createFilament } from "../../application/use-case/create-filament"
import { CreateNozzleInput, createNozzle } from "../../application/use-case/create-nozzle"
import { CreatePlateInput, createPlate } from "../../application/use-case/create-plate"
import { CreateProductInput, createProduct } from "../../application/use-case/create-product"
import { CreateTasksInput, createTasks } from "../../application/use-case/create-tasks"
import { deletePlate } from "../../application/use-case/delete-plate"
import { deleteTask } from "../../application/use-case/delete-task"
import { listPlates } from "../../application/use-case/list-plates"
import { listQueue } from "../../application/use-case/list-queue"
import { listTasks } from "../../application/use-case/list-tasks"
import { planQueue } from "../../application/use-case/plan-queue"
import {
	RecordFilamentTestInput,
	recordFilamentTest,
} from "../../application/use-case/record-filament-test"
import { RecordPrintJobInput, recordPrintJob } from "../../application/use-case/record-print-job"
import {
	RecordSpoolPurchaseInput,
	recordSpoolPurchase,
} from "../../application/use-case/record-spool-purchase"
import { reopenTask } from "../../application/use-case/reopen-task"
import { SetFittedInput, setFitted } from "../../application/use-case/set-fitted"
import { UpdateFilamentInput, updateFilament } from "../../application/use-case/update-filament"
import { UpdatePlateInput, updatePlate } from "../../application/use-case/update-plate"
import {
	UpdateQueueEntryInput,
	updateQueueEntry,
} from "../../application/use-case/update-queue-entry"
import { UpdateTaskInput, updateTask } from "../../application/use-case/update-task"
import { PlateId } from "../../domain/models/plate-id"
import type { Readiness } from "../../domain/models/readiness"
import { IdGeneratorLive } from "../../domain/services/id-generator"
import { RepositoriesLive } from "./repositories-live"

// These tests empty the database they run in, so they only accept one whose name ends in _test.
const url = Option.fromUndefinedOr(process.env.TEST_DATABASE_URL).pipe(
	Option.filter((value) => URL.canParse(value) && new URL(value).pathname.endsWith("_test")),
)

const SqlTest = PgClient.layer({
	url: Redacted.make(Option.getOrElse(url, () => "postgres://unused")),
})

const TestLive = Layer.mergeAll(RepositoriesLive, IdGeneratorLive).pipe(Layer.provideMerge(SqlTest))

const decoded =
	<A, I, B, E, R>(schema: Schema.Codec<A, I>, useCase: (input: A) => Effect.Effect<B, E, R>) =>
	(input: I) =>
		Schema.decodeUnknownEffect(schema)(input).pipe(Effect.flatMap(useCase))

const addDesign = decoded(CreateDesignInput, createDesign)
const addFilament = decoded(CreateFilamentInput, createFilament)
const changeFilament = decoded(UpdateFilamentInput, updateFilament)
const buySpool = decoded(RecordSpoolPurchaseInput, recordSpoolPurchase)
const addNozzle = decoded(CreateNozzleInput, createNozzle)
const addBed = decoded(CreateBedInput, createBed)
const setAsFitted = decoded(SetFittedInput, setFitted)
const addTest = decoded(RecordFilamentTestInput, recordFilamentTest)
const addProduct = decoded(CreateProductInput, createProduct)
const addPlate = decoded(CreatePlateInput, createPlate)
const changePlate = decoded(UpdatePlateInput, updatePlate)
const addRun = decoded(AddQueueEntryInput, addQueueEntry)
const changeRun = decoded(UpdateQueueEntryInput, updateQueueEntry)
const addTasks = decoded(CreateTasksInput, createTasks)
const changeTask = decoded(UpdateTaskInput, updateTask)
const recordJob = decoded(RecordPrintJobInput, recordPrintJob)

const emptyDatabase = Effect.gen(function* () {
	const db = yield* makeWithDefaults()

	yield* migrate(db, {
		migrationsFolder: new URL("../../../drizzle/migrations", import.meta.url).pathname,
	})
	yield* db.execute(sql`truncate design, filament, nozzle, bed, task, queue_entry cascade`)
	yield* db.execute(sql`truncate fitted_nozzle, fitted_bed`)
})

const fittedOn = (position: "left-nozzle" | "right-nozzle") => ({
	nozzleKey: position === "left-nozzle" ? "left-04" : "right-04",
	bedKey: "textured",
})

const temperatures = { nozzleMinC: 245, nozzleMaxC: 245, bedC: 70 }

const currentSlice = { current: true, changed: [] }

const staleSlice = { current: false, changed: ["anchor.step"] }

// A workshop in which the plate "body" passes every check.
const readyWorkshop = Effect.gen(function* () {
	yield* emptyDatabase
	yield* addDesign({ slug: "shrimp-hotel", name: "Shrimp hotel" })
	yield* addFilament({
		key: "petg-white",
		name: "PETG white",
		brand: "ELEGOO",
		material: "PETG",
		nozzleSettings: [{ diameterMm: 0.4, slicerPreset: "Generic PETG", nozzleTemperatureC: 245 }],
		bedSettings: [{ bedType: "Textured PEI Plate", usable: true, bedTemperatureC: 70 }],
		limits: {
			nozzleMinC: 230,
			nozzleMaxC: 260,
			bedMinC: 60,
			bedMaxC: 80,
			maxFlowMm3PerS: null,
			basis: "maker",
			source: "The label.",
		},
	})
	const spool = yield* buySpool({
		filamentKey: "petg-white",
		shop: "Amazon",
		purchasedOn: "2026-11-20",
		priceYen: 2400,
		netGrams: 1000,
	})

	for (const key of ["left-04", "right-04"]) {
		yield* addNozzle({
			key,
			name: key,
			diameterMm: 0.4,
			flow: "standard",
			material: "Hardened steel",
			fits: "either",
		})
	}

	yield* addBed({ key: "textured", name: "Textured", bedType: "Textured PEI Plate" })
	yield* setAsFitted({ position: "left-nozzle", key: "left-04" })
	yield* setAsFitted({ position: "right-nozzle", key: "right-04" })
	yield* setAsFitted({ position: "bed", key: "textured" })

	for (const position of ["left-nozzle", "right-nozzle"] as const) {
		yield* addTest({ filamentKey: "petg-white", position, ...fittedOn(position), passed: true })
	}

	yield* addProduct({ designSlug: "shrimp-hotel", sku: "HOTEL", name: "Hotel", stockTarget: 2 })
	const plate = yield* addPlate({
		designSlug: "shrimp-hotel",
		name: "body",
		nozzleDiameterMm: 0.4,
		bedType: "Textured PEI Plate",
		outputs: [{ productSku: "HOTEL", quantity: 1 }],
		filaments: [{ filamentKey: "petg-white", grams: 100, temperatures }],
		slice: currentSlice,
	})

	return { plate, spool }
})

const readinessOf = (id: PlateId) =>
	listPlates({}).pipe(
		Effect.flatMap((plates) =>
			Effect.fromOption(Arr.findFirst(plates, (plate) => plate.id === id)),
		),
		Effect.map((plate) => plate.readiness),
	)

const notPassing = ({ checks }: Readiness) =>
	checks.filter(({ state }) => state !== "pass").map(({ kind, state }) => `${kind} ${state}`)

const ticks = ({
	plateWashed,
	rightPlateOn,
	levelingOn,
	firstLayerWatched,
}: {
	readonly plateWashed: boolean
	readonly rightPlateOn: boolean
	readonly levelingOn: boolean
	readonly firstLayerWatched: boolean
}) => [plateWashed, rightPlateOn, levelingOn, firstLayerWatched]

const allTicked = {
	plateWashed: true,
	rightPlateOn: true,
	levelingOn: true,
	firstLayerWatched: true,
}

describe.skipIf(Option.isNone(url))("ready to print, against Postgres", () => {
	// The tests share one database, so they run one at a time.
	layer(TestLive, { excludeTestServices: true, concurrent: false })((it) => {
		it.effect("stores the report and temperatures, and keeps the report when it is omitted", () =>
			Effect.gen(function* () {
				const { plate } = yield* readyWorkshop

				expect(plate.filaments[0]?.temperatures).toStrictEqual(
					Option.some({ ...temperatures, bedC: Option.some(70) }),
				)
				expect(Option.map(plate.slice, ({ current }) => current)).toStrictEqual(Option.some(true))

				const renamed = yield* changePlate({
					id: plate.id,
					notes: "Brim on.",
					filaments: [{ filamentKey: "petg-white", grams: 90 }],
				})

				expect(renamed.slice).toStrictEqual(plate.slice)
				expect(renamed.filaments[0]?.temperatures).toStrictEqual(Option.none())

				const stale = yield* changePlate({ id: plate.id, slice: staleSlice })

				expect(Option.map(stale.slice, ({ changed }) => changed)).toStrictEqual(
					Option.some(["anchor.step"]),
				)
			}),
		)

		it.effect("is ready until a filament of the plate changes after the report", () =>
			Effect.gen(function* () {
				const { plate } = yield* readyWorkshop
				const before = yield* readinessOf(plate.id)

				expect(notPassing(before)).toStrictEqual([])
				expect(before.ready).toBe(true)

				yield* changeFilament({ key: "petg-white", notes: "Dried." })

				expect(notPassing(yield* readinessOf(plate.id))).toStrictEqual(["slice unknown"])

				yield* changePlate({ id: plate.id, slice: currentSlice })

				expect((yield* readinessOf(plate.id)).ready).toBe(true)
			}),
		)

		it.effect("refuses a plate that is not ready and stores nothing", () =>
			Effect.gen(function* () {
				const { plate } = yield* readyWorkshop

				yield* changePlate({ id: plate.id, slice: staleSlice })

				const refused = yield* Effect.flip(addRun({ plateId: plate.id, purpose: "stock" }))

				expect(refused).toMatchObject({
					_tag: "PlateNotReady",
					name: "body",
					checks: [
						{
							kind: "slice",
							state: "fail",
							detail: Option.some("Changed since the plate was sliced: anchor.step."),
						},
					],
				})
				expect(yield* listQueue()).toStrictEqual([])
			}),
		)

		it.effect("adds it with printAnyway, and is ready to start after three ticks", () =>
			Effect.gen(function* () {
				const { plate } = yield* readyWorkshop

				yield* changePlate({ id: plate.id, slice: staleSlice })

				const added = yield* addRun({ plateId: plate.id, purpose: "stock", printAnyway: true })

				expect(added.printAnyway).toBe(true)
				expect(ticks(added)).toStrictEqual([false, false, false, false])
				expect(added.readyToStart).toBe(false)

				const washed = yield* changeRun({ id: added.id, plateWashed: true, rightPlateOn: true })

				expect(washed.readyToStart).toBe(false)

				const leveled = yield* changeRun({ id: added.id, levelingOn: true })

				expect(ticks(leveled)).toStrictEqual([true, true, true, false])
				expect(leveled.readyToStart).toBe(true)

				const [queued] = yield* listQueue()

				expect(queued).toMatchObject({ printAnyway: true, readyToStart: true })
				expect(queued && Option.map(queued.readiness, ({ ready }) => ready)).toStrictEqual(
					Option.some(false),
				)
			}),
		)

		it.effect(
			"reads readiness live: a ready run stops being startable when the spool runs out",
			() =>
				Effect.gen(function* () {
					const { plate, spool } = yield* readyWorkshop
					const added = yield* addRun({ plateId: plate.id, purpose: "stock" })
					const ticked = yield* changeRun({ id: added.id, ...allTicked })

					expect(ticked.readyToStart).toBe(true)

					yield* recordJob({
						startedAt: "2026-11-29T10:00:00+09:00",
						outcome: "success",
						purpose: "personal",
						filaments: [{ spoolId: spool.id, grams: 950 }],
					})
					const [queued] = yield* listQueue()

					expect(queued?.readyToStart).toBe(false)
					expect(queued && Option.map(queued.readiness, notPassing)).toStrictEqual(
						Option.some(["filament fail"]),
					)
				}),
		)

		it.effect("leaves the tested check out of a test run", () =>
			Effect.gen(function* () {
				const { plate } = yield* readyWorkshop

				yield* addTest({
					filamentKey: "petg-white",
					position: "left-nozzle",
					...fittedOn("left-nozzle"),
					passed: false,
				})

				const refused = yield* Effect.flip(addRun({ plateId: plate.id, purpose: "stock" }))
				const added = yield* addRun({ plateId: plate.id, purpose: "test" })

				expect(refused).toMatchObject({ checks: [{ kind: "tested", state: "fail" }] })
				expect(added.printAnyway).toBe(false)
				expect(Option.map(added.readiness, ({ ready }) => ready)).toStrictEqual(Option.some(true))
			}),
		)

		it.effect("adds a run without a plate, which only its ticks keep from starting", () =>
			Effect.gen(function* () {
				yield* readyWorkshop

				const added = yield* addRun({ label: "Calibration cube", purpose: "personal" })

				expect(added.readiness).toStrictEqual(Option.none())
				expect(added.readyToStart).toBe(false)

				const ticked = yield* changeRun({ id: added.id, ...allTicked })

				expect(ticked).toMatchObject({ printAnyway: false, readyToStart: true })
			}),
		)

		it.effect("unticks the run after a failed print, and when it is queued again by hand", () =>
			Effect.gen(function* () {
				const { plate } = yield* readyWorkshop
				const added = yield* addRun({ plateId: plate.id, purpose: "stock" })

				yield* changeRun({ id: added.id, ...allTicked, status: "printing" })
				yield* recordJob({
					startedAt: "2026-11-29T10:00:00+09:00",
					outcome: "failed",
					purpose: "stock",
					plate: "body",
					filaments: [],
				})
				const [failed] = yield* listQueue()

				expect(failed?.status).toBe("queued")
				expect(failed && ticks(failed)).toStrictEqual([false, false, false, false])

				yield* changeRun({ id: added.id, ...allTicked })
				const cancelled = yield* changeRun({ id: added.id, status: "cancelled" })
				const requeued = yield* changeRun({ id: added.id, status: "queued" })

				expect(ticks(cancelled)).toStrictEqual([true, true, true, true])
				expect(ticks(requeued)).toStrictEqual([false, false, false, false])
			}),
		)

		it.effect("plans runs for a plate that is not ready, each showing why", () =>
			Effect.gen(function* () {
				const { plate } = yield* readyWorkshop

				yield* changePlate({ id: plate.id, slice: staleSlice })

				const { added } = yield* planQueue()

				expect(added).toHaveLength(2)
				expect(added.map((entry) => entry.printAnyway)).toStrictEqual([false, false])
				expect(added.map((entry) => Option.map(entry.readiness, notPassing))).toStrictEqual([
					Option.some(["slice fail"]),
					Option.some(["slice fail"]),
				])
				expect(yield* listQueue()).toHaveLength(2)
			}),
		)

		it.effect("sets and clears printAnyway on a planned run", () =>
			Effect.gen(function* () {
				const { plate } = yield* readyWorkshop

				yield* changePlate({ id: plate.id, slice: staleSlice })

				const {
					added: [planned],
				} = yield* planQueue()
				const { id } = yield* Effect.fromOption(Option.fromUndefinedOr(planned))
				const ticked = yield* changeRun({ id, ...allTicked })

				expect(ticked.readyToStart).toBe(false)

				const allowed = yield* changeRun({ id, printAnyway: true })

				expect(allowed).toMatchObject({ printAnyway: true, readyToStart: true })
				expect(ticks(allowed)).toStrictEqual([true, true, true, true])

				const noted = yield* changeRun({ id, notes: "Brim on." })

				expect(noted.printAnyway).toBe(true)

				const withdrawn = yield* changeRun({ id, printAnyway: false })

				expect(withdrawn).toMatchObject({ printAnyway: false, readyToStart: false })
			}),
		)

		it.effect("blocks a plate of another design while a task before it is open", () =>
			Effect.gen(function* () {
				const { plate } = yield* readyWorkshop

				yield* addDesign({ slug: "dryer-stand", name: "Dryer stand" })
				const [task] = yield* addTasks({
					tasks: [
						{
							text: "Print the coupon",
							who: "owner",
							designSlug: "dryer-stand",
							neededBeforePlateIds: [plate.id],
						},
					],
				})
				const { id } = yield* Effect.fromOption(Option.fromUndefinedOr(task))

				expect(task?.neededBeforePlates).toStrictEqual([
					{ id: plate.id, name: "body", designSlug: "shrimp-hotel" },
				])
				expect(notPassing(yield* readinessOf(plate.id))).toStrictEqual(["tasks fail"])

				yield* completeTask({ id })

				expect((yield* readinessOf(plate.id)).ready).toBe(true)

				yield* reopenTask({ id })

				expect(notPassing(yield* readinessOf(plate.id))).toStrictEqual(["tasks fail"])

				const kept = yield* changeTask({ id, text: "Print the stand coupon" })

				expect(kept.neededBeforePlates).toHaveLength(1)

				const cleared = yield* changeTask({ id, neededBeforePlateIds: [] })

				expect(cleared.neededBeforePlates).toStrictEqual([])
				expect((yield* readinessOf(plate.id)).ready).toBe(true)
			}),
		)

		it.effect("drops a task's links with the plate or the task, and refuses an unknown plate", () =>
			Effect.gen(function* () {
				const { plate } = yield* readyWorkshop
				const spare = yield* addPlate({ designSlug: "shrimp-hotel", name: "spare", outputs: [] })
				const unknown = PlateId.make("01902d4e-7a1c-7c3f-bf2a-000000000999")
				const refused = yield* Effect.flip(
					addTasks({
						tasks: [
							{ text: "Measure", who: "owner" },
							{ text: "Print", who: "owner", neededBeforePlateIds: [unknown] },
						],
					}),
				)

				expect(refused).toMatchObject({ _tag: "PlateNotFound", id: unknown })
				expect(yield* listTasks({ state: "all" })).toStrictEqual([])

				const [first, second] = yield* addTasks({
					tasks: [
						{ text: "Measure", who: "owner", neededBeforePlateIds: [spare.id, plate.id] },
						{ text: "Print", who: "owner", neededBeforePlateIds: [plate.id] },
					],
				})

				expect(first?.neededBeforePlates.map(({ name }) => name)).toStrictEqual(["body", "spare"])

				yield* deletePlate({ id: spare.id })
				const { id } = yield* Effect.fromOption(Option.fromUndefinedOr(second))
				yield* deleteTask({ id })

				const left = yield* listTasks({ state: "all" })

				expect(left.map((task) => task.neededBeforePlates.map(({ name }) => name))).toStrictEqual([
					["body"],
				])
			}),
		)
	})
})
