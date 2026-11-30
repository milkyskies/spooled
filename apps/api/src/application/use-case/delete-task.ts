import { Effect, Schema } from "effect"
import { type Task, TaskId } from "../../domain/models/task"
import type { TaskNotFound } from "../../domain/models/task-not-found"
import type { DbError } from "../../domain/repositories/db-error"
import { TaskRepository } from "../../domain/repositories/task-repository"
import { getTask } from "./get-task"

export const DeleteTaskInput = Schema.Struct({
	id: TaskId.annotate({ description: "The id of the task, from ListTasks." }),
})
export type DeleteTaskInput = typeof DeleteTaskInput.Type

export const deleteTask = (
	input: DeleteTaskInput,
): Effect.Effect<Task, DbError | TaskNotFound, TaskRepository> =>
	Effect.gen(function* () {
		const tasks = yield* TaskRepository
		const task = yield* getTask(input.id)

		yield* tasks.remove(input.id)

		return task
	}).pipe(Effect.withSpan("deleteTask", { attributes: { "task.id": input.id } }))
