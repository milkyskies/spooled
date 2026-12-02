import { describe, expect, layer } from "@effect/vitest"
import { sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Option } from "effect"
import { deleteUpkeepTask, setPrinterBaseline } from "../../application/use-case/change-upkeep"
import { createUpkeepTask } from "../../application/use-case/create-upkeep-task"
import { getSettings } from "../../application/use-case/get-settings"
import { getUpkeep } from "../../application/use-case/get-upkeep"
import { markUpkeepDone } from "../../application/use-case/mark-upkeep-done"
import { emptyDatabase, TestLive, testDatabaseUrl } from "./test-database"

const newTask = {
	name: "Lubricate the rods",
	note: Option.none(),
	ownerKind: "printer",
	nozzleKey: Option.none(),
	bedKey: Option.none(),
	intervalHours: Option.some(100),
	intervalSource: Option.some("owner"),
} as const

describe.skipIf(Option.isNone(testDatabaseUrl))("upkeep in the database", () => {
	layer(TestLive, { concurrent: false })((it) => {
		it.effect("keeps the log when its task is deleted", () =>
			Effect.gen(function* () {
				yield* emptyDatabase

				const id = yield* createUpkeepTask(newTask)

				yield* markUpkeepDone({ taskId: id, comment: Option.some("greased"), doneBy: "owner" })
				yield* deleteUpkeepTask(id)

				const overview = yield* getUpkeep

				expect(overview.tasks).toEqual([])
				expect(overview.log.map((entry) => [entry.taskName, entry.taskId])).toEqual([
					["Lubricate the rods", Option.none()],
				])
			}),
		)

		it.effect("refuses an interval without a source at the database", () =>
			Effect.gen(function* () {
				yield* emptyDatabase

				const db = yield* makeWithDefaults()
				const failure = yield* db
					.execute(
						sql`insert into upkeep_task (id, name, owner_kind, interval_hours) values (gen_random_uuid(), 'x', 'printer', 5)`,
					)
					.pipe(Effect.flip)

				expect(String(failure)).toContain("upkeep_task")
			}),
		)

		it.effect("stores the baseline without touching the cost settings", () =>
			Effect.gen(function* () {
				yield* emptyDatabase

				const before = yield* getSettings({})

				yield* setPrinterBaseline({ hours: 12 })

				const overview = yield* getUpkeep

				expect(overview.printerBaselineMinutes).toBe(720)
				expect(yield* getSettings({})).toEqual(before)
			}),
		)
	})
})
