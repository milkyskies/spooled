import { Effect, Schema } from "effect"
import type { DesignNotFound } from "../../domain/models/design-not-found"
import type { PlateNotFound } from "../../domain/models/plate-not-found"
import {
	NeededBeforePlateIds,
	type Task,
	TaskId,
	TaskText,
	TaskWho,
	WaitingFor,
} from "../../domain/models/task"
import type { TaskInAnotherDesign } from "../../domain/models/task-in-another-design"
import type { TaskNotFound } from "../../domain/models/task-not-found"
import { Slug } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import type { DesignRepository } from "../../domain/repositories/design-repository"
import type { PlateRepository } from "../../domain/repositories/plate-repository"
import { TaskRepository } from "../../domain/repositories/task-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { IdGenerator } from "../../domain/services/id-generator"
import { getTask } from "./get-task"
import { placeInDesign } from "./place-in-design"
import { requirePlates } from "./require-plates"
import { resolveTaskDesign } from "./resolve-task-design"

export const NewTaskInput = Schema.Struct({
	text: TaskText,
	who: TaskWho,
	designSlug: Schema.OptionFromOptionalNullOr(
		Slug.annotate({
			description: "The design the task belongs to. Leave out for a task of no design.",
		}),
	),
	beforeTaskId: Schema.OptionFromOptionalNullOr(
		TaskId.annotate({
			description:
				"Put the task directly before this one, an id from ListTasks with the same designSlug. Leave out to add it last.",
		}),
	),
	waitingFor: Schema.OptionFromOptionalNullOr(WaitingFor),
	neededBeforePlateIds: Schema.optionalKey(NeededBeforePlateIds),
})
export type NewTaskInput = typeof NewTaskInput.Type

export const CreateTasksInput = Schema.Struct({
	tasks: Schema.Array(NewTaskInput).check(Schema.isMinLength(1)).annotate({
		description: "The tasks in the order to do them. If one is refused, none is added.",
	}),
})
export type CreateTasksInput = typeof CreateTasksInput.Type

const createTask = (input: NewTaskInput) =>
	Effect.gen(function* () {
		const tasks = yield* TaskRepository
		const ids = yield* IdGenerator
		const id = TaskId.make(yield* ids.nextId())
		const designId = yield* resolveTaskDesign(input.designSlug)

		yield* tasks.insert({
			id,
			text: input.text,
			who: input.who,
			designId,
			waitingFor: input.waitingFor,
			neededBeforePlateIds: input.neededBeforePlateIds ?? [],
		})
		yield* placeInDesign(id, designId, input.beforeTaskId)

		return id
	})

export const createTasks = (
	input: CreateTasksInput,
): Effect.Effect<
	ReadonlyArray<Task>,
	DbError | DesignNotFound | PlateNotFound | TaskNotFound | TaskInAnotherDesign,
	TaskRepository | DesignRepository | PlateRepository | Transactor | IdGenerator
> =>
	Effect.gen(function* () {
		const transactor = yield* Transactor

		return yield* transactor.run(
			Effect.gen(function* () {
				const tasks = yield* TaskRepository

				yield* tasks.lock()
				yield* requirePlates(input.tasks.flatMap((task) => task.neededBeforePlateIds ?? []))

				const ids = yield* Effect.forEach(input.tasks, createTask)

				// Read back after every task has its place, because a later one can move an earlier one along.
				return yield* Effect.forEach(ids, getTask)
			}),
		)
	}).pipe(Effect.withSpan("createTasks", { attributes: { "task.count": input.tasks.length } }))
