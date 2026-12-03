import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { retryAction, skipAction } from "../../application/use-case/change-action"
import { listActions } from "../../application/use-case/list-actions"
import { listPrintEvents } from "../../application/use-case/list-print-events"
import { Api } from "./api"
import { httpFailure } from "./http-failure"

export const ActionsHandlersLive = HttpApiBuilder.group(Api, "actions", (handlers) =>
	handlers
		.handle("listActions", ({ query }) => listActions(query).pipe(Effect.mapError(httpFailure)))
		.handle("retryAction", ({ params }) => retryAction(params).pipe(Effect.mapError(httpFailure)))
		.handle("skipAction", ({ params }) => skipAction(params).pipe(Effect.mapError(httpFailure)))
		.handle("listPrintEvents", ({ params }) =>
			listPrintEvents({ printJobId: params.id }).pipe(Effect.mapError(httpFailure)),
		),
)
