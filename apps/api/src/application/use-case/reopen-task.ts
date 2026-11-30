import { Effect, Schema } from "effect"
import { type Task, TaskId } from "../../domain/models/task"
import type { TaskNotFound } from "../../domain/models/task-not-found"
import type { DbError } from "../../domain/repositories/db-error"
import { TaskRepository } from "../../domain/repositories/task-repository"
import { getTask } from "./get-task"

export const ReopenTaskInput = Schema.Struct({
	id: TaskId.annotate({ description: "The id of the task, from ListTasks." }),
})
export type ReopenTaskInput = typeof ReopenTaskInput.Type

export const reopenTask = (
	input: ReopenTaskInput,
): Effect.Effect<Task, DbError | TaskNotFound, TaskRepository> =>
	Effect.gen(function* () {
		const tasks = yield* TaskRepository

		yield* tasks.reopen(input.id)

		return yield* getTask(input.id)
	}).pipe(Effect.withSpan("reopenTask", { attributes: { "task.id": input.id } }))
