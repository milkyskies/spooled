import { useSuspenseQuery } from "@tanstack/react-query"
import { useState } from "react"
import { withTicks } from "@/features/shared/task-list"
import { type Task, TaskTick } from "@/models/task"
import { getTasksQueryOptions } from "@/services/api/task/get-tasks-query-options"
import { usePendingTicks, useTickTask } from "@/services/api/task/use-tick-task"

export interface FailedTick {
	readonly text: string
	readonly done: boolean
	readonly error: Error
}

export interface TaskTicks {
	readonly tasks: ReadonlyArray<Task>
	// Ticked or reopened on this visit.
	readonly touched: ReadonlySet<string>
	readonly failed: ReadonlyMap<string, FailedTick>
	readonly toggle: (task: Task) => void
	readonly dismiss: (id: string) => void
}

export const useTaskTicks = (): TaskTicks => {
	const { data: stored } = useSuspenseQuery(getTasksQueryOptions())
	const [touched, setTouched] = useState<ReadonlySet<string>>(new Set())
	const [failed, setFailed] = useState<ReadonlyMap<string, FailedTick>>(new Map())
	const pending = usePendingTicks()
	const tasks = withTicks(stored, pending, new Date())

	const tick = useTickTask({
		onError: (refused, error) => {
			const text = stored.find((task) => task.id === refused.id)?.text ?? ""

			setFailed((current) => new Map(current).set(refused.id, { text, done: refused.done, error }))
		},
	})

	const dismiss = (id: string) => {
		setFailed((current) => new Map([...current].filter(([failedId]) => failedId !== id)))
	}

	const toggle = (task: Task) => {
		setTouched((current) => new Set(current).add(task.id))
		dismiss(task.id)
		tick.mutate(new TaskTick({ id: task.id, done: task.doneAt === undefined }))
	}

	return { tasks, touched, failed, toggle, dismiss }
}
