import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { listAgentWrites } from "../../application/use-case/list-agent-writes"
import { listAssistants } from "../../application/use-case/list-assistants"
import { Api } from "./api"
import { httpFailure } from "./http-failure"

export const AssistantsHandlersLive = HttpApiBuilder.group(Api, "assistants", (handlers) =>
	handlers
		.handle("listAssistants", () => listAssistants().pipe(Effect.mapError(httpFailure)))
		.handle("listAgentWrites", ({ query }) =>
			listAgentWrites(query).pipe(Effect.mapError(httpFailure)),
		),
)
