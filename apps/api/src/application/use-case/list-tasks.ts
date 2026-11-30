import { Effect, Schema } from "effect"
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
		Schema.Literals(["open", "done", "all"]).annotate({
			description: "open, done, or all for both. Defaults to open.",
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

		if (input.designSlug) yield* getDesignBySlug({ slug: input.designSlug })

		return yield* tasks.findAll({ ...input, state: input.state ?? "open" })
	}).pipe(Effect.withSpan("listTasks"))
