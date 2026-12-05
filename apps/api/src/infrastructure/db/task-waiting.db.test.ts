import { describe, expect, layer } from "@effect/vitest"
import { Effect, Option } from "effect"
import { CompleteTaskInput, completeTask } from "../../application/use-case/complete-task"
import { CreateDesignInput, createDesign } from "../../application/use-case/create-design"
import { CreateTasksInput, createTasks } from "../../application/use-case/create-tasks"
import { getDesignBySlug } from "../../application/use-case/get-design-by-slug"
import { ListTasksInput, listTasks } from "../../application/use-case/list-tasks"
import { UpdateTaskInput, updateTask } from "../../application/use-case/update-task"
import { Slug } from "../../domain/models/values"
import { decoded, emptyDatabase, TestLive, testDatabaseUrl } from "./test-database"

const addDesign = decoded(CreateDesignInput, createDesign)
const addTasks = decoded(CreateTasksInput, createTasks)
const finish = decoded(CompleteTaskInput, completeTask)
const changeTask = decoded(UpdateTaskInput, updateTask)
const list = decoded(ListTasksInput, listTasks)

const textsOf = (state?: "open" | "waiting" | "done" | "all") =>
	list(state ? { state } : {}).pipe(Effect.map((tasks) => tasks.map((task) => task.text)))

const workshop = Effect.gen(function* () {
	yield* emptyDatabase
	yield* addDesign({ slug: "charger", name: "Charger" })

	const tasks = yield* addTasks({
		tasks: [
			{ text: "Model the cable channel", who: "agent", designSlug: "charger" },
			{
				text: "Test charging",
				who: "owner",
				designSlug: "charger",
				waitingFor: "  The splitter arrives  ",
			},
			{ text: "Photograph the charger", who: "owner", designSlug: "charger" },
		],
	})

	const [first, waiting, last] = tasks.map((task) => task.id)

	return {
		first: first ?? "",
		waiting: waiting ?? "",
		last: last ?? "",
	}
})

describe.skipIf(Option.isNone(testDatabaseUrl))("tasks that wait, against Postgres", () => {
	layer(TestLive, { concurrent: false })((it) => {
		it.effect("keeps a waiting task out of the open list and lists it as waiting", () =>
			Effect.gen(function* () {
				const ids = yield* workshop

				yield* finish({ id: ids.last })

				expect(yield* textsOf()).toStrictEqual(["Model the cable channel"])
				expect(yield* textsOf("open")).toStrictEqual(["Model the cable channel"])
				expect(yield* textsOf("waiting")).toStrictEqual(["Test charging"])
				expect(yield* textsOf("done")).toStrictEqual(["Photograph the charger"])
				expect(yield* textsOf("all")).toStrictEqual([
					"Model the cable channel",
					"Test charging",
					"Photograph the charger",
				])

				const [waiting] = yield* list({ state: "waiting" })

				expect(waiting?.id).toBe(ids.waiting)
				expect(Option.getOrNull(waiting?.waitingFor ?? Option.none())).toBe("The splitter arrives")
			}),
		)

		it.effect("puts a task back in the open list when its wait is cleared", () =>
			Effect.gen(function* () {
				const ids = yield* workshop

				const ready = yield* changeTask({ id: ids.waiting, waitingFor: null })

				expect(Option.isNone(ready.waitingFor)).toBe(true)
				expect(yield* textsOf()).toStrictEqual([
					"Model the cable channel",
					"Test charging",
					"Photograph the charger",
				])

				const later = yield* changeTask({ id: ids.first, waitingFor: "The render is approved" })
				const kept = yield* changeTask({ id: ids.first, text: "Model the cable channel again" })

				expect(Option.getOrNull(later.waitingFor)).toBe("The render is approved")
				expect(Option.getOrNull(kept.waitingFor)).toBe("The render is approved")
			}),
		)

		it.effect("gives a design the first task that waits for nothing as its next step", () =>
			Effect.gen(function* () {
				const ids = yield* workshop

				yield* changeTask({ id: ids.first, waitingFor: "The render is approved" })

				const design = yield* getDesignBySlug({ slug: Slug.make("charger") })

				expect(Option.getOrNull(design.firstOpenTask)?.text).toBe("Photograph the charger")
				expect(design.openTaskCount).toBe(1)
			}),
		)

		it.effect("refuses a blank wait", () =>
			Effect.gen(function* () {
				const ids = yield* workshop

				const refused = yield* changeTask({ id: ids.first, waitingFor: "   " }).pipe(Effect.flip)

				expect(refused._tag).toBe("SchemaError")
			}),
		)
	})
})
