import { Effect, Option } from "effect"
import type { Task, TaskId } from "../../domain/models/task"
import { TaskNotFound } from "../../domain/models/task-not-found"
import type { DbError } from "../../domain/repositories/db-error"
import { TaskRepository } from "../../domain/repositories/task-repository"

export const getTask = (id: TaskId): Effect.Effect<Task, DbError | TaskNotFound, TaskRepository> =>
	Effect.gen(function* () {
		const tasks = yield* TaskRepository
		const found = yield* tasks.findById(id)

		if (Option.isNone(found)) return yield* new TaskNotFound({ id })

		return found.value
	}).pipe(Effect.withSpan("getTask", { attributes: { "task.id": id } }))
