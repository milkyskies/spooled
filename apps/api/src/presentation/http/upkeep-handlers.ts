import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import {
	deleteUpkeepLogEntry,
	deleteUpkeepTask,
	setPrinterBaseline,
} from "../../application/use-case/change-upkeep"
import { createUpkeepTask } from "../../application/use-case/create-upkeep-task"
import { getUpkeep } from "../../application/use-case/get-upkeep"
import { markUpkeepDone } from "../../application/use-case/mark-upkeep-done"
import { Api } from "./api"

export const UpkeepHandlersLive = HttpApiBuilder.group(Api, "upkeep", (handlers) =>
	handlers
		.handle("getUpkeep", () =>
			getUpkeep.pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		)
		.handle("createUpkeepTask", ({ payload }) =>
			createUpkeepTask(payload).pipe(
				Effect.map((id) => ({ id })),
				Effect.catchTag("DbError", (error) => Effect.die(error)),
			),
		)
		.handle("deleteUpkeepTask", ({ params }) =>
			deleteUpkeepTask(params.id).pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		)
		.handle("markUpkeepDone", ({ params, payload }) =>
			markUpkeepDone({ taskId: params.id, comment: payload.comment, doneBy: "owner" }).pipe(
				Effect.catchTag("DbError", (error) => Effect.die(error)),
			),
		)
		.handle("deleteUpkeepLogEntry", ({ params }) =>
			deleteUpkeepLogEntry(params.id).pipe(
				Effect.catchTag("DbError", (error) => Effect.die(error)),
			),
		)
		.handle("setPrinterBaseline", ({ payload }) =>
			setPrinterBaseline(payload).pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		),
)
