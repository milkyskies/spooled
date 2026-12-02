import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { retryAction, skipAction } from "../../application/use-case/change-action"
import { listActions } from "../../application/use-case/list-actions"
import { listPrintEvents } from "../../application/use-case/list-print-events"
import { Api } from "./api"

export const ActionsHandlersLive = HttpApiBuilder.group(Api, "actions", (handlers) =>
	handlers
		.handle("listActions", ({ query }) =>
			listActions(query).pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		)
		.handle("retryAction", ({ params }) =>
			retryAction(params).pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		)
		.handle("skipAction", ({ params }) =>
			skipAction(params).pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		)
		.handle("listPrintEvents", ({ params }) =>
			listPrintEvents({ printJobId: params.id }).pipe(
				Effect.catchTag("DbError", (error) => Effect.die(error)),
			),
		),
)
