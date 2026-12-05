import { describe, expect, it } from "vitest"
import { designOptions, filterTasks, noDesign } from "@/features/tasks/task-filter"
import { Task } from "@/models/task"

const task = (id: string, fields: Partial<ConstructorParameters<typeof Task>[0]> = {}) =>
	new Task({
		id,
		designSlug: "coaster",
		designName: "Coaster",
		text: `Task ${id}`,
		who: "owner",
		doneAt: undefined,
		waitingFor: undefined,
		neededBeforePlates: [],
		createdAt: "2026-11-01T09:00:00Z",
		...fields,
	})

const ids = (tasks: ReadonlyArray<Task>) => tasks.map((entry) => entry.id)

const tasks = [
	task("a"),
	task("b", { designSlug: undefined, designName: undefined }),
	task("c", { who: "agent" }),
	task("d", { doneAt: "2026-11-02T09:00:00Z" }),
	task("e", { doneAt: "2026-11-03T09:00:00Z", designSlug: "lamp", designName: "Lamp" }),
]

const none = new Set<string>()

describe("filterTasks", () => {
	it("lists the open tasks of the owner grouped by design", () => {
		expect(
			ids(filterTasks(tasks, { view: "owner", show: "open", design: undefined }, none)),
		).toEqual(["a", "b"])
	})

	it("lists every finished task, the latest first", () => {
		expect(ids(filterTasks(tasks, { view: "all", show: "done", design: undefined }, none))).toEqual(
			["e", "d"],
		)
	})

	it("keeps a task reopened on this visit among the finished ones", () => {
		const reopened = tasks.map((entry) =>
			entry.id === "d" ? task("d", { doneAt: undefined }) : entry,
		)

		expect(
			ids(filterTasks(reopened, { view: "all", show: "done", design: undefined }, new Set(["d"]))),
		).toEqual(["e", "d"])
	})

	it("keeps only the tasks of no design", () => {
		expect(ids(filterTasks(tasks, { view: "all", show: "open", design: noDesign }, none))).toEqual([
			"b",
		])
	})
})

describe("designOptions", () => {
	it("names each design once, by name, with no design last", () => {
		expect(designOptions(tasks)).toEqual([
			{ value: "coaster", label: "Coaster" },
			{ value: "lamp", label: "Lamp" },
			{ value: noDesign, label: "No design" },
		])
	})
})
