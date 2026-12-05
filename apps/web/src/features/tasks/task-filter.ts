import { groupByDesign, splitTasks, type TaskView } from "@/features/shared/task-list"
import type { Task } from "@/models/task"

export type TaskShow = "open" | "waiting" | "done"

export const noDesign = "_none"

export interface TaskFilter {
	readonly view: TaskView
	readonly show: TaskShow
	// A design slug, noDesign for tasks of no design, or undefined for every task.
	readonly design: string | undefined
}

export interface DesignOption {
	readonly value: string
	readonly label: string
}

const inDesign = (design: string | undefined) => (task: Task) => {
	if (design === undefined) return true
	if (design === noDesign) return task.designSlug === undefined

	return task.designSlug === design
}

// Open tasks keep their design order, so the rows read as the to-do list the owner and the agents arrange. A task ticked or reopened on this visit stays where it was until the owner leaves.
export const filterTasks = (
	tasks: ReadonlyArray<Task>,
	filter: TaskFilter,
	touched: ReadonlySet<string>,
): ReadonlyArray<Task> => {
	const { listed, waiting, done } = splitTasks(tasks, filter.view, touched)
	const inDesignOrder = (shown: ReadonlyArray<Task>) =>
		groupByDesign(shown)
			.flatMap((group) => group.tasks)
			.filter(inDesign(filter.design))

	if (filter.show === "open") return inDesignOrder(listed)
	if (filter.show === "waiting") return inDesignOrder(waiting)

	const reopened = listed.filter((task) => task.doneAt === undefined && touched.has(task.id))
	const ticked = listed.filter((task) => task.doneAt !== undefined)

	return [...ticked, ...done, ...reopened].filter(inDesign(filter.design))
}

export const designOptions = (tasks: ReadonlyArray<Task>): ReadonlyArray<DesignOption> => {
	const names = new Map<string, string>()

	for (const task of tasks) {
		if (task.designSlug !== undefined)
			names.set(task.designSlug, task.designName ?? task.designSlug)
	}

	const designs = [...names]
		.map(([value, label]) => ({ value, label }))
		.toSorted((left, right) => left.label.localeCompare(right.label))
	const anyWithout = tasks.some((task) => task.designSlug === undefined)

	return anyWithout ? [...designs, { value: noDesign, label: "No design" }] : designs
}
