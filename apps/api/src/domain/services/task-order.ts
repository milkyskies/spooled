import { Option } from "effect"
import type { TaskId } from "../models/task"

// None for before puts the task last. A task placed before itself stays where it is.
export const placeTask = (
	order: ReadonlyArray<TaskId>,
	id: TaskId,
	before: Option.Option<TaskId>,
): ReadonlyArray<TaskId> => {
	if (Option.contains(before, id)) return order

	const others = order.filter((other) => other !== id)
	const index = Option.match(before, {
		onNone: () => others.length,
		onSome: (beforeId) => others.indexOf(beforeId),
	})

	return others.toSpliced(index === -1 ? others.length : index, 0, id)
}
