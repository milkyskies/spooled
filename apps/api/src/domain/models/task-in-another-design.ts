import { Schema } from "effect"
import { TaskId } from "./task"

export class TaskInAnotherDesign extends Schema.TaggedError<TaskInAnotherDesign>()(
	"TaskInAnotherDesign",
	{ beforeTaskId: TaskId },
) {
	readonly category = "refused"
	readonly retry = "after-fix"

	override get message() {
		return `The task "${this.beforeTaskId}" belongs to another design, and a task's place is among the tasks of its own design. Pass the designSlug of that task, or leave beforeTaskId out.`
	}
}
