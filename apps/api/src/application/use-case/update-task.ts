import { Effect, Equal, Option, Schema } from "effect"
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
import { getTask } from "./get-task"
import { placeInDesign } from "./place-in-design"
import { requirePlates } from "./require-plates"
import { resolveTaskDesign } from "./resolve-task-design"

export const UpdateTaskChanges = Schema.Struct({
	text: Schema.optionalKey(TaskText),
	who: Schema.optionalKey(TaskWho),
	designSlug: Schema.optionalKey(
		Schema.OptionFromNullOr(
			Slug.annotate({
				description:
					"Move the task to this design, last unless beforeTaskId is passed. Omit to keep its design. Pass null for no design.",
			}),
		),
	),
	beforeTaskId: Schema.optionalKey(
		Schema.OptionFromNullOr(
			TaskId.annotate({
				description:
					"Move the task directly before this one of the same design, an id from ListTasks. Pass null to move it last. Omit to keep its place.",
			}),
		),
	),
	waitingFor: Schema.optionalKey(
		Schema.OptionFromNullOr(
			WaitingFor.annotate({
				description:
					"What the task now waits for. Pass null when the wait is over, which puts the task back in the open list. Omit to keep it.",
			}),
		),
	),
	neededBeforePlateIds: Schema.optionalKey(
		NeededBeforePlateIds.annotate({
			description:
				"Replaces the whole list of plates that wait for the task, ids from ListPlates. An empty list clears it. Omit to keep the current list.",
		}),
	),
})

export const UpdateTaskInput = Schema.Struct({
	id: TaskId.annotate({ description: "The id of the task, from ListTasks." }),
	...UpdateTaskChanges.fields,
})
export type UpdateTaskInput = typeof UpdateTaskInput.Type

const storeChanges = (input: UpdateTaskInput) =>
	Effect.gen(function* () {
		const tasks = yield* TaskRepository

		yield* tasks.lock()

		const current = yield* getTask(input.id)
		const designSlug = input.designSlug ?? current.designSlug
		const designId = yield* resolveTaskDesign(designSlug)
		// An old slug of the task's own design names the same design, so the ids are compared and not the slugs.
		const currentDesignId = yield* resolveTaskDesign(current.designSlug)
		const changesDesign = !Equal.equals(designId, currentDesignId)

		yield* requirePlates(input.neededBeforePlateIds ?? [])

		yield* tasks.update(input.id, {
			...(input.text !== undefined && { text: input.text }),
			...(input.who && { who: input.who }),
			...(changesDesign && { designId }),
			...(input.waitingFor && { waitingFor: input.waitingFor }),
			...(input.neededBeforePlateIds && { neededBeforePlateIds: input.neededBeforePlateIds }),
		})

		if (changesDesign || input.beforeTaskId) {
			yield* placeInDesign(input.id, designId, input.beforeTaskId ?? Option.none())
		}

		return yield* getTask(input.id)
	})

export const updateTask = (
	input: UpdateTaskInput,
): Effect.Effect<
	Task,
	DbError | TaskNotFound | DesignNotFound | PlateNotFound | TaskInAnotherDesign,
	TaskRepository | DesignRepository | PlateRepository | Transactor
> =>
	Effect.gen(function* () {
		const transactor = yield* Transactor

		return yield* transactor.run(storeChanges(input))
	}).pipe(Effect.withSpan("updateTask", { attributes: { "task.id": input.id } }))
