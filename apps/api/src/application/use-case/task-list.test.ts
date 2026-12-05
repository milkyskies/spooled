import { describe, expect, it } from "@effect/vitest"
import { Effect, Option, Schema } from "effect"
import { Design, DesignId } from "../../domain/models/design"
import { DesignNotFound } from "../../domain/models/design-not-found"
import { Task, TaskId } from "../../domain/models/task"
import { TaskInAnotherDesign } from "../../domain/models/task-in-another-design"
import { TaskNotFound } from "../../domain/models/task-not-found"
import { Slug } from "../../domain/models/values"
import { CreateTasksInput, createTasks } from "./create-tasks"
import { makeTasksLive } from "./in-memory-tasks"
import { listTasks } from "./list-tasks"
import { UpdateTaskInput, updateTask } from "./update-task"

const hotel = new Design({
	id: DesignId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b01"),
	slug: Slug.make("shrimp-hotel"),
	name: "Shrimp hotel",
	status: "drafting",
	openTaskCount: 0,
	firstOpenTask: Option.none(),
	notes: Option.none(),
	pictureUpdatedAt: Option.none(),
	createdAt: new Date(0),
	updatedAt: new Date(0),
})

const hook = new Design({
	...hotel,
	id: DesignId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b02"),
	slug: Slug.make("hook"),
	name: "Hook",
})

const taskId = (digit: number) => TaskId.make(`01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b9${digit}`)

const task = (digit: number, text: string, design: Option.Option<Design>, position: number) =>
	new Task({
		id: taskId(digit),
		designSlug: Option.map(design, (entry) => entry.slug),
		designName: Option.map(design, (entry) => entry.name),
		text,
		who: "owner",
		doneAt: Option.none(),
		waitingFor: Option.none(),
		position,
		neededBeforePlates: [],
		createdAt: new Date(0),
		updatedAt: new Date(0),
	})

const stored = [
	task(1, "Measure", Option.some(hotel), 0),
	task(2, "Print", Option.some(hotel), 1),
	task(3, "Photograph", Option.some(hotel), 2),
	task(4, "Screw", Option.some(hook), 0),
	task(5, "Tidy", Option.none(), 0),
]

const tasksLive = () => makeTasksLive([hotel, hook], stored)

const create = (input: typeof CreateTasksInput.Encoded) =>
	Schema.decodeUnknownEffect(CreateTasksInput)(input).pipe(Effect.flatMap(createTasks))

const update = (input: typeof UpdateTaskInput.Encoded) =>
	Schema.decodeUnknownEffect(UpdateTaskInput)(input).pipe(Effect.flatMap(updateTask))

const textsOf = (slug: string | null) =>
	listTasks({ state: "all" }).pipe(
		Effect.map((tasks) =>
			tasks
				.filter((entry) => Option.getOrNull(entry.designSlug) === slug)
				.map((entry) => entry.text),
		),
	)

describe("createTasks", () => {
	it.effect("adds several in the order sent, last or before a named task", () =>
		Effect.gen(function* () {
			const before = { designSlug: "shrimp-hotel", beforeTaskId: taskId(2), who: "agent" } as const
			const created = yield* create({
				tasks: [
					{ text: " Buy ", who: "owner", designSlug: "shrimp-hotel" },
					{ ...before, text: "Model" },
					{ ...before, text: "Slice" },
					{ text: "Sweep", who: "owner" },
				],
			})

			expect(created.map((entry) => entry.text)).toEqual(["Buy", "Model", "Slice", "Sweep"])
			expect(yield* textsOf("shrimp-hotel")).toEqual([
				"Measure",
				"Model",
				"Slice",
				"Print",
				"Photograph",
				"Buy",
			])
			expect(yield* textsOf(null)).toEqual(["Tidy", "Sweep"])
		}).pipe(Effect.provide(tasksLive())),
	)

	it.effect("adds none when one is refused", () =>
		Effect.gen(function* () {
			const good = { text: "Buy", who: "owner", designSlug: "shrimp-hotel" } as const
			const unknownDesign = yield* Effect.flip(
				create({ tasks: [good, { ...good, designSlug: "nowhere" }] }),
			)
			const unknownTask = yield* Effect.flip(
				create({ tasks: [good, { ...good, beforeTaskId: taskId(9) }] }),
			)
			const otherDesign = yield* Effect.flip(
				create({ tasks: [good, { ...good, beforeTaskId: taskId(4) }] }),
			)

			expect(unknownDesign).toBeInstanceOf(DesignNotFound)
			expect(unknownTask).toBeInstanceOf(TaskNotFound)
			expect(otherDesign).toBeInstanceOf(TaskInAnotherDesign)
			expect(yield* textsOf("shrimp-hotel")).toEqual(["Measure", "Print", "Photograph"])
		}).pipe(Effect.provide(tasksLive())),
	)

	it.effect("refuses a blank text, a text over 1000 characters and an empty list", () =>
		Effect.gen(function* () {
			const refused = [
				[{ text: " \n", who: "owner" }],
				[{ text: "a".repeat(1001), who: "owner" }],
				[],
			] as const

			for (const tasks of refused) {
				expect(yield* Effect.flip(create({ tasks }))).toBeInstanceOf(Schema.SchemaError)
			}

			expect(yield* create({ tasks: [{ text: "a".repeat(1000), who: "owner" }] })).toHaveLength(1)
		}).pipe(Effect.provide(tasksLive())),
	)
})

describe("updateTask", () => {
	it.effect("changes only what is sent and keeps the place", () =>
		Effect.gen(function* () {
			const changed = yield* update({ id: taskId(2), text: "Print twice", who: "agent" })

			expect(changed.who).toBe("agent")
			expect(yield* textsOf("shrimp-hotel")).toEqual(["Measure", "Print twice", "Photograph"])
		}).pipe(Effect.provide(tasksLive())),
	)

	it.effect("moves a task before another, and last for null", () =>
		Effect.gen(function* () {
			yield* update({ id: taskId(3), beforeTaskId: taskId(1) })
			expect(yield* textsOf("shrimp-hotel")).toEqual(["Photograph", "Measure", "Print"])

			yield* update({ id: taskId(1), beforeTaskId: null })
			expect(yield* textsOf("shrimp-hotel")).toEqual(["Photograph", "Print", "Measure"])
		}).pipe(Effect.provide(tasksLive())),
	)

	it.effect("moves a task to another design, last or before a task of that design", () =>
		Effect.gen(function* () {
			yield* update({ id: taskId(1), designSlug: "hook" })
			yield* update({ id: taskId(2), designSlug: "hook", beforeTaskId: taskId(4) })
			yield* update({ id: taskId(3), designSlug: null })

			expect(yield* textsOf("hook")).toEqual(["Print", "Screw", "Measure"])
			expect(yield* textsOf("shrimp-hotel")).toEqual([])
			expect(yield* textsOf(null)).toEqual(["Tidy", "Photograph"])
		}).pipe(Effect.provide(tasksLive())),
	)

	it.effect("refuses a place in another design and leaves the task as it was", () =>
		Effect.gen(function* () {
			const refused = yield* Effect.flip(
				update({ id: taskId(1), text: "Changed", beforeTaskId: taskId(4) }),
			)

			expect(refused).toBeInstanceOf(TaskInAnotherDesign)
			expect(yield* textsOf("shrimp-hotel")).toEqual(["Measure", "Print", "Photograph"])
		}).pipe(Effect.provide(tasksLive())),
	)
})
