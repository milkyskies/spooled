import { Effect, Schema } from "effect"
import { Tool, Toolkit } from "effect/ai"
import { CompleteTaskInput, completeTask } from "../../application/use-case/complete-task"
import { CreateTasksInput, createTasks } from "../../application/use-case/create-tasks"
import { DeleteTaskInput, deleteTask } from "../../application/use-case/delete-task"
import { ListTasksInput, listTasks } from "../../application/use-case/list-tasks"
import { ReopenTaskInput, reopenTask } from "../../application/use-case/reopen-task"
import { UpdateTaskInput, updateTask } from "../../application/use-case/update-task"
import { DesignNotFound } from "../../domain/models/design-not-found"
import { Failure } from "../../domain/models/failure"
import { PlateNotFound } from "../../domain/models/plate-not-found"
import { Task } from "../../domain/models/task"
import { TaskInAnotherDesign } from "../../domain/models/task-in-another-design"
import { TaskNotFound } from "../../domain/models/task-not-found"
import type { DesignRepository } from "../../domain/repositories/design-repository"
import type { PlateRepository } from "../../domain/repositories/plate-repository"
import type { TaskRepository } from "../../domain/repositories/task-repository"
import type { Transactor } from "../../domain/repositories/transactor"
import type { FailureLog } from "../../domain/services/failure-log"
import type { IdGenerator } from "../../domain/services/id-generator"
import { answerTool } from "./tool-failure"

const ListTasksTool = Tool.make("ListTasks", {
	description:
		"Read the to-do list, to answer a question such as what is left to do, what should I do next or what can an agent pick up. Returns every open task in one call, grouped by design and in the order to do them, so the first task of a design is its next step. who is owner (the person) or agent (an AI assistant). Filter by designSlug, by who, or with state (open, done or all). doneAt is null while a task is open. A designSlug of null means a task of no design. neededBeforePlates lists the plates that are not ready to print while the task is open. Prints waiting for the printer are in ListQueue.",
	parameters: ListTasksInput,
	success: Schema.Struct({ tasks: Schema.Array(Task) }),
	failure: Failure,
}).annotate(Tool.Readonly, true)

const CreateTasksTool = Tool.make("CreateTasks", {
	description:
		"Add one or more tasks to the to-do list. Use it when the user names something to do, or when work on a design leaves something open. Pass several in the order to do them. They are all added, or none if one is refused. A task goes last in its design's list unless beforeTaskId names the task it comes before. Set who to owner for what a person must do (buy, measure, photograph, print, decide) and agent for what an AI assistant can do. When a plate must not be printed before the task is done, name it in neededBeforePlateIds, whichever design the plate belongs to. Check ListTasks first, so nothing is listed twice.",
	parameters: CreateTasksInput,
	success: Schema.Struct({ tasks: Schema.Array(Task) }),
	failure: Failure,
})

const UpdateTaskTool = Tool.make("UpdateTask", {
	description:
		"Record a change to one task, found by its id from ListTasks: its text, who does it, its design, its place in the order, or the plates that wait for it. Only the fields you pass change, and neededBeforePlateIds replaces the whole list. To make a task the design's next step, pass the id of the current first open task as beforeTaskId. To mark a task done use CompleteTask.",
	parameters: UpdateTaskInput,
	success: Task,
	failure: Failure,
})

const CompleteTaskTool = Tool.make("CompleteTask", {
	description:
		"Mark one task done, found by its id from ListTasks, as soon as its work is finished. A task already done keeps the time it was first done.",
	parameters: CompleteTaskInput,
	success: Task,
	failure: Failure,
}).annotate(Tool.Idempotent, true)

const ReopenTaskTool = Tool.make("ReopenTask", {
	description:
		"Make one done task open again, found by its id from ListTasks with state done: it was marked done by mistake, or its work turned out unfinished. It returns to its place in the order, and the plates that need it wait for it again.",
	parameters: ReopenTaskInput,
	success: Task,
	failure: Failure,
}).annotate(Tool.Idempotent, true)

const DeleteTaskTool = Tool.make("DeleteTask", {
	description:
		"Remove one task for good, found by its id from ListTasks, only when it was added by mistake. Never delete a finished task: mark it done with CompleteTask, so the record of it stays. Returns the removed task.",
	parameters: DeleteTaskInput,
	success: Task,
	failure: Failure,
})

export const TasksToolkit = Toolkit.make(
	ListTasksTool,
	CreateTasksTool,
	UpdateTaskTool,
	CompleteTaskTool,
	ReopenTaskTool,
	DeleteTaskTool,
)

export const TasksToolHandlersLive = TasksToolkit.toLayer(
	Effect.gen(function* () {
		const services = yield* Effect.context<
			FailureLog | TaskRepository | DesignRepository | PlateRepository | Transactor | IdGenerator
		>()

		return {
			ListTasks: (input) =>
				listTasks(input).pipe(
					Effect.map((tasks) => ({ tasks })),
					answerTool(services),
				),
			CreateTasks: (input) =>
				createTasks(input).pipe(
					Effect.map((tasks) => ({ tasks })),
					answerTool(services),
				),
			UpdateTask: (input) => updateTask(input).pipe(answerTool(services)),
			CompleteTask: (input) => completeTask(input).pipe(answerTool(services)),
			ReopenTask: (input) => reopenTask(input).pipe(answerTool(services)),
			DeleteTask: (input) => deleteTask(input).pipe(answerTool(services)),
		}
	}),
)
