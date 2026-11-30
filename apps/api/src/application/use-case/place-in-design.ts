import { Effect, Option } from "effect"
import type { DesignId } from "../../domain/models/design"
import type { TaskId } from "../../domain/models/task"
import { TaskInAnotherDesign } from "../../domain/models/task-in-another-design"
import { TaskRepository } from "../../domain/repositories/task-repository"
import { placeTask } from "../../domain/services/task-order"
import { getTask } from "./get-task"

// Run it in a transaction that holds the task lock, after the task's design is stored.
export const placeInDesign = (
	id: TaskId,
	designId: Option.Option<DesignId>,
	before: Option.Option<TaskId>,
) =>
	Effect.gen(function* () {
		const tasks = yield* TaskRepository
		const order = yield* tasks.findOrder(designId)

		if (Option.isSome(before) && !order.includes(before.value)) {
			yield* getTask(before.value)

			return yield* new TaskInAnotherDesign({ beforeTaskId: before.value })
		}

		yield* tasks.setOrder(placeTask(order, id, before))
	})
