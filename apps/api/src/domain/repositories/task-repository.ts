import { Context, type Effect, type Option } from "effect"
import type { DesignId } from "../models/design"
import type { PlateId } from "../models/plate-id"
import type { Task, TaskId, TaskWho } from "../models/task"
import type { Slug } from "../models/values"
import type { DbError } from "./db-error"

// open is the tasks that can be done now. unfinished adds the waiting ones, which still hold back the plates that need them.
export type TaskState = "open" | "waiting" | "unfinished" | "done" | "all"

export type TaskFilter = {
	readonly designSlug?: Slug
	readonly who?: TaskWho
	readonly state: TaskState
}

export type NewTask = Pick<Task, "id" | "text" | "who"> & {
	readonly designId: Option.Option<DesignId>
	readonly waitingFor: Option.Option<string>
	readonly neededBeforePlateIds: ReadonlyArray<PlateId>
}

// An absent key keeps the stored value.
export type TaskPatch = {
	readonly text?: string
	readonly who?: TaskWho
	readonly designId?: Option.Option<DesignId>
	// None clears the wait.
	readonly waitingFor?: Option.Option<string>
	// Replaces the whole list.
	readonly neededBeforePlateIds?: ReadonlyArray<PlateId>
}

export class TaskRepository extends Context.Service<
	TaskRepository,
	{
		// Only one transaction at a time changes the order of tasks. Run it before reading the order.
		readonly lock: () => Effect.Effect<void, DbError>
		// By design name, tasks of no design last, and in order within a design.
		readonly findAll: (filter: TaskFilter) => Effect.Effect<ReadonlyArray<Task>, DbError>
		readonly findById: (id: TaskId) => Effect.Effect<Option.Option<Task>, DbError>
		// Done tasks included. None means the tasks of no design.
		readonly findOrder: (
			designId: Option.Option<DesignId>,
		) => Effect.Effect<ReadonlyArray<TaskId>, DbError>
		// The new task has no place until setOrder gives it one.
		readonly insert: (task: NewTask) => Effect.Effect<void, DbError>
		readonly update: (id: TaskId, patch: TaskPatch) => Effect.Effect<void, DbError>
		readonly setOrder: (ids: ReadonlyArray<TaskId>) => Effect.Effect<void, DbError>
		// Leaves a task that is already done as it is.
		readonly complete: (id: TaskId) => Effect.Effect<void, DbError>
		// Leaves a task that is already open as it is.
		readonly reopen: (id: TaskId) => Effect.Effect<void, DbError>
		readonly remove: (id: TaskId) => Effect.Effect<void, DbError>
	}
>()("TaskRepository") {}
