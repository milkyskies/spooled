import { Effect, Schema, Struct } from "effect"
import type { DesignNotFound } from "../../domain/models/design-not-found"
import { type Task, TaskWho } from "../../domain/models/task"
import { Slug } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import type { DesignRepository } from "../../domain/repositories/design-repository"
import { TaskRepository } from "../../domain/repositories/task-repository"
import { getDesignBySlug } from "./get-design-by-slug"

export const ListTasksInput = Schema.Struct({
	designSlug: Schema.optionalKey(
		Slug.annotate({ description: "Only the tasks of this design. Omit for every design's." }),
	),
	who: Schema.optionalKey(
		TaskWho.annotate({
			description:
				"Only the tasks of owner (the person) or agent (an AI assistant). Omit for both.",
		}),
	),
	state: Schema.optionalKey(
		Schema.Literals(["open", "waiting", "done", "all"]).annotate({
			description:
				"open for the tasks that can be done now, waiting for the open tasks that wait for something, done, or all. Defaults to open.",
		}),
	),
})
export type ListTasksInput = typeof ListTasksInput.Type

export const listTasks = (
	input: ListTasksInput,
): Effect.Effect<
	ReadonlyArray<Task>,
	DbError | DesignNotFound,
	TaskRepository | DesignRepository
> =>
	Effect.gen(function* () {
		const tasks = yield* TaskRepository

		const design = input.designSlug ? yield* getDesignBySlug({ slug: input.designSlug }) : undefined

		// The repository filters on the design's current slug, which an old slug in the input is not.
		return yield* tasks.findAll({
			...Struct.omit(input, ["designSlug"]),
			...(design && { designSlug: design.slug }),
			state: input.state ?? "open",
		})
	}).pipe(Effect.withSpan("listTasks"))
