import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer, Option } from "effect"
import { AlertSubject } from "../../domain/models/alert"
import { PrintJobRecord } from "../../domain/models/print-job"
import { PrintJobId } from "../../domain/models/print-job-id"
import { UpkeepOwner, UpkeepTask, UpkeepTaskId } from "../../domain/models/upkeep"
import { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import { SettingRepository } from "../../domain/repositories/setting-repository"
import { IdGenerator } from "../../domain/services/id-generator"
import { alertDueUpkeep } from "./alert-due-upkeep"
import { deleteUpkeepLogEntry } from "./change-upkeep"
import { createUpkeepTask } from "./create-upkeep-task"
import { getUpkeep } from "./get-upkeep"
import { makeAlertStore, makeAlertsLive } from "./in-memory-alerts"
import { makeFittedLive, makeFittedStore, nozzle } from "./in-memory-fitted"
import { makeUpkeepLive, makeUpkeepStore } from "./in-memory-upkeep"
import { markUpkeepDone } from "./mark-upkeep-done"

const unused = () => Effect.die("not used")

const taskId = UpkeepTaskId.make("01902d4e-7a1c-7c3f-bf2a-000000000010")

const printerTask = (intervalHours: number | undefined) =>
	new UpkeepTask({
		id: taskId,
		name: "Clean the nozzle",
		note: Option.none(),
		owner: UpkeepOwner.cases.Printer.make({}),
		intervalHours: Option.fromUndefinedOr(intervalHours),
		intervalSource: Option.fromUndefinedOr(intervalHours === undefined ? undefined : "owner"),
		createdAt: new Date(0),
	})

const run = (minutes: number) =>
	new PrintJobRecord({
		id: PrintJobId.make("01902d4e-7a1c-7c3f-bf2a-000000000050"),
		startedAt: new Date(0),
		finishedAt: Option.none(),
		minutes: Option.some(minutes),
		plate: Option.none(),
		designId: Option.none(),
		outcome: "success",
		purpose: "stock",
		failureReason: Option.none(),
		notes: Option.none(),
		source: "manual",
		printerJobId: Option.none(),
		needsReview: false,
		startedOutside: false,
		outsideStart: Option.none(),
		reviewNote: Option.none(),
		gramsEstimate: Option.none(),
		plateId: Option.none(),
		leftNozzleId: Option.none(),
		rightNozzleId: Option.none(),
		bedId: Option.none(),
		createdAt: new Date(0),
		updatedAt: new Date(0),
		designSlug: Option.none(),
		filaments: [],
		outputs: [],
		plateOutputs: [],
		leftNozzleKey: Option.none(),
		rightNozzleKey: Option.none(),
		bedKey: Option.none(),
	})

const makeTestLive = (
	upkeep: ReturnType<typeof makeUpkeepStore>,
	alerts: ReturnType<typeof makeAlertStore>,
	minutes: ReadonlyArray<number>,
) => {
	let nextId = 100

	return Layer.mergeAll(
		makeUpkeepLive(upkeep),
		makeFittedLive(makeFittedStore([nozzle(1, "left-04")])),
		makeAlertsLive(alerts),
		Layer.succeed(PrintJobRepository, {
			findForUpdate: unused,
			update: unused,
			countPlateRuns: unused,
			findById: unused,
			findByPrinterJobId: unused,
			insert: unused,
			findAll: () => Effect.succeed(minutes.map((each) => run(each))),
		}),
		Layer.succeed(SettingRepository, { findStored: () => Effect.succeed({}), save: unused }),
		Layer.succeed(IdGenerator, {
			nextId: () =>
				Effect.sync(() => `01902d4e-7a1c-7c3f-bf2a-${String(nextId++).padStart(12, "0")}`),
		}),
	)
}

describe("upkeep", () => {
	it.effect("a task turns due at exactly its interval and restarts when done", () => {
		const upkeep = makeUpkeepStore([printerTask(2)])

		return Effect.gen(function* () {
			const before = yield* getUpkeep.pipe(
				Effect.provide(makeTestLive(upkeep, makeAlertStore(), [60, 59])),
			)
			const at = yield* getUpkeep.pipe(
				Effect.provide(makeTestLive(upkeep, makeAlertStore(), [60, 60])),
			)

			expect(before.tasks[0]?.state).toBe("ok")
			expect(at.tasks[0]?.state).toBe("due")

			yield* markUpkeepDone({ taskId, comment: Option.some("cold pull"), doneBy: "owner" }).pipe(
				Effect.provide(makeTestLive(upkeep, makeAlertStore(), [60, 60])),
			)

			const after = yield* getUpkeep.pipe(
				Effect.provide(makeTestLive(upkeep, makeAlertStore(), [60, 60])),
			)

			expect(after.tasks[0]?.state).toBe("ok")
			expect(after.tasks[0]?.minutesSinceDone).toBe(0)
			expect(after.log[0]?.minutesAtDone).toBe(120)
		})
	})

	it.effect("deleting the entry returns the task to its earlier state", () => {
		const upkeep = makeUpkeepStore([printerTask(2)])
		const live = makeTestLive(upkeep, makeAlertStore(), [60, 60])

		return Effect.gen(function* () {
			const entry = yield* markUpkeepDone({
				taskId,
				comment: Option.none(),
				doneBy: "owner",
			})

			yield* deleteUpkeepLogEntry(entry.id)

			const overview = yield* getUpkeep

			expect(overview.tasks[0]?.state).toBe("due")
			expect(overview.log).toEqual([])
		}).pipe(Effect.provide(live))
	})

	it.effect("refuses an interval without its source", () =>
		Effect.gen(function* () {
			const error = yield* createUpkeepTask({
				name: "Clean the nozzle",
				note: Option.none(),
				ownerKind: "printer",
				nozzleKey: Option.none(),
				bedKey: Option.none(),
				intervalHours: Option.some(100),
				intervalSource: Option.none(),
			}).pipe(Effect.flip)

			expect(error._tag).toBe("UpkeepIntervalNeedsSource")
		}).pipe(Effect.provide(makeTestLive(makeUpkeepStore(), makeAlertStore(), []))),
	)

	it.effect("raises an alert once, for the print that reaches the interval", () => {
		const alerts = makeAlertStore()

		alerts.settings = { ...alerts.settings, upkeepDue: true }

		return Effect.gen(function* () {
			yield* alertDueUpkeep(run(30)).pipe(
				Effect.provide(makeTestLive(makeUpkeepStore([printerTask(2)]), alerts, [60, 30])),
			)
			yield* alertDueUpkeep(run(30)).pipe(
				Effect.provide(makeTestLive(makeUpkeepStore([printerTask(2)]), alerts, [60, 30, 30])),
			)
			yield* alertDueUpkeep(run(30)).pipe(
				Effect.provide(makeTestLive(makeUpkeepStore([printerTask(2)]), alerts, [60, 60, 30])),
			)

			const subjects = [...alerts.alerts.values()].map((alert) => alert.subject)

			expect(subjects).toHaveLength(1)
			expect(subjects.map((subject) => AlertSubject.guards.UpkeepDue(subject))).toEqual([true])
		})
	})

	it.effect("raises nothing while the event is off, which is the default", () => {
		const alerts = makeAlertStore()

		return alertDueUpkeep(run(30)).pipe(
			Effect.provide(makeTestLive(makeUpkeepStore([printerTask(1)]), alerts, [30, 30])),
			Effect.map(() => expect(alerts.alerts.size).toBe(0)),
		)
	})
})
