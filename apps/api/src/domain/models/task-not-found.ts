import { Schema } from "effect"
import { TaskId } from "./task"

export class TaskNotFound extends Schema.TaggedError<TaskNotFound>()("TaskNotFound", {
	id: TaskId,
}) {
	readonly category = "missing"
	readonly retry = "after-fix"

	override get message() {
		return `No task has the id "${this.id}". Use an id from the task list.`
	}
}
