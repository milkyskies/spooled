import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { completeTask } from "../../application/use-case/complete-task"
import { createTasks } from "../../application/use-case/create-tasks"
import { deleteTask } from "../../application/use-case/delete-task"
import { listTasks } from "../../application/use-case/list-tasks"
import { reopenTask } from "../../application/use-case/reopen-task"
import { updateTask } from "../../application/use-case/update-task"
import { Api } from "./api"
import { httpFailure } from "./http-failure"

export const TasksHandlersLive = HttpApiBuilder.group(Api, "tasks", (handlers) =>
	handlers
		.handle("listTasks", ({ query }) => listTasks(query).pipe(Effect.mapError(httpFailure)))
		.handle("createTasks", ({ payload }) => createTasks(payload).pipe(Effect.mapError(httpFailure)))
		.handle("updateTask", ({ params, payload }) =>
			updateTask({ ...payload, ...params }).pipe(Effect.mapError(httpFailure)),
		)
		.handle("completeTask", ({ params }) => completeTask(params).pipe(Effect.mapError(httpFailure)))
		.handle("reopenTask", ({ params }) => reopenTask(params).pipe(Effect.mapError(httpFailure)))
		.handle("deleteTask", ({ params }) => deleteTask(params).pipe(Effect.mapError(httpFailure))),
)
