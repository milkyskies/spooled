import { describe, expect, it } from "vitest"
import {
	countOpen,
	groupByDesign,
	moveTarget,
	splitTasks,
	withTicks,
} from "@/features/shared/task-list"
import { Task, TaskTick } from "@/models/task"

const at = new Date("2026-11-30T09:00:00Z")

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

describe("withTicks", () => {
	it("shows every unanswered tick at once, and the last one of a task ticked twice", () => {
		const ticks = [
			new TaskTick({ id: "a", done: true }),
			new TaskTick({ id: "b", done: true }),
			new TaskTick({ id: "a", done: false }),
		]

		const shown = withTicks([task("a"), task("b"), task("c")], ticks, at)

		expect(shown.map((entry) => entry.doneAt)).toEqual([undefined, at.toISOString(), undefined])
	})
})

describe("splitTasks", () => {
	it("keeps a task ticked on this visit in its place and lists older done tasks newest first", () => {
		const tasks = [
			task("a"),
			task("b", { doneAt: "2026-11-30T09:00:00Z" }),
			task("c", { doneAt: "2026-11-01T09:00:00Z" }),
			task("d", { doneAt: "2026-11-20T09:00:00Z" }),
			task("e", { who: "agent" }),
		]

		const { listed, done } = splitTasks(tasks, "owner", new Set(["b"]))

		expect(ids(listed)).toEqual(["a", "b"])
		expect(ids(done)).toEqual(["d", "c"])
	})

	it("keeps a waiting task out of the open list and out of the open count", () => {
		const tasks = [
			task("a"),
			task("b", { waitingFor: "The splitter arrives" }),
			task("c", { waitingFor: "The glue has set", doneAt: "2026-11-30T09:00:00Z" }),
		]

		const { listed, waiting, done } = splitTasks(tasks, "owner", new Set())

		expect(ids(listed)).toEqual(["a"])
		expect(ids(waiting)).toEqual(["b"])
		expect(ids(done)).toEqual(["c"])
		expect(countOpen(tasks, "owner")).toBe(1)
	})
})

describe("groupByDesign", () => {
	it("keeps the order of designs and tasks, with tasks of no design in a group of their own", () => {
		const noDesign = { designSlug: undefined, designName: undefined }
		const groups = groupByDesign([task("b"), task("a"), task("c", noDesign)])

		expect(groups.map((group) => [group.designName, ids(group.tasks)])).toEqual([
			["Coaster", ["b", "a"]],
			[undefined, ["c"]],
		])
	})
})

describe("moveTarget", () => {
	const all = ["a", "b", "c", "d"].map((id) => task(id))
	const shown = all.filter((entry) => entry.id !== "c")

	it("moves past the next task on screen and stays put at the ends", () => {
		expect(moveTarget(all, shown, "d", "up")).toBe("b")
		expect(moveTarget(all, shown, "a", "down")).toBe("c")
		expect(moveTarget(all, shown, "b", "down")).toBe(null)
		expect(moveTarget(all, shown, "a", "up")).toBe(undefined)
		expect(moveTarget(all, shown, "d", "down")).toBe(undefined)
	})
})
