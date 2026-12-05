import { Task, type TaskTick, type TaskWho } from "@/models/task"

export type TaskView = TaskWho | "all"

export interface TaskGroup {
	readonly designSlug: string | undefined
	readonly designName: string | undefined
	readonly tasks: ReadonlyArray<Task>
}

// Shows ticks the server has not answered yet. A later tick of the same task wins.
export const withTicks = (
	tasks: ReadonlyArray<Task>,
	ticks: ReadonlyArray<TaskTick>,
	now: Date,
): ReadonlyArray<Task> => {
	const done = new Map(ticks.map((tick) => [tick.id, tick.done]))

	return tasks.map((task) => {
		const ticked = done.get(task.id)

		if (ticked === undefined) return task

		return new Task({ ...task, doneAt: ticked ? (task.doneAt ?? now.toISOString()) : undefined })
	})
}

const inView = (view: TaskView) => (task: Task) => view === "all" || task.who === view

export const isWaiting = (task: Task) => task.doneAt === undefined && task.waitingFor !== undefined

const isOpen = (task: Task) => task.doneAt === undefined && task.waitingFor === undefined

// A task ticked on this visit stays in its place, so the rows under the finger do not move and a wrong tick is undone where it happened.
export const splitTasks = (
	tasks: ReadonlyArray<Task>,
	view: TaskView,
	touched: ReadonlySet<string>,
) => {
	const viewed = tasks.filter(inView(view))

	return {
		listed: viewed.filter((task) => isOpen(task) || touched.has(task.id)),
		waiting: viewed.filter((task) => isWaiting(task) && !touched.has(task.id)),
		done: viewed
			.filter((task) => task.doneAt !== undefined && !touched.has(task.id))
			.toSorted((left, right) => (right.doneAt ?? "").localeCompare(left.doneAt ?? "")),
	}
}

export const groupByDesign = (tasks: ReadonlyArray<Task>): ReadonlyArray<TaskGroup> => {
	const slugs = [...new Set(tasks.map((task) => task.designSlug))]

	return slugs.map((designSlug) => {
		const grouped = tasks.filter((task) => task.designSlug === designSlug)

		return { designSlug, designName: grouped[0]?.designName, tasks: grouped }
	})
}

// A waiting task is not counted, because it cannot be done yet.
export const countOpen = (tasks: ReadonlyArray<Task>, view: TaskView) =>
	tasks.filter(inView(view)).filter(isOpen).length

export type MoveDirection = "up" | "down"

// The id to move a task before, null for last, or undefined when it cannot move that way. It passes the next task the owner can see, and any hidden ones in between.
export const moveTarget = (
	designTasks: ReadonlyArray<Task>,
	shown: ReadonlyArray<Task>,
	id: string,
	direction: MoveDirection,
): string | null | undefined => {
	const index = shown.findIndex((task) => task.id === id)

	if (direction === "up") return shown[index - 1]?.id

	const passed = shown[index + 1]

	if (index === -1 || !passed) return undefined

	const after = designTasks.findIndex((task) => task.id === passed.id) + 1

	return designTasks[after]?.id ?? null
}
