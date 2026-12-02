import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { listAgentWrites } from "../../application/use-case/list-agent-writes"
import { listAssistants } from "../../application/use-case/list-assistants"
import { Api } from "./api"

export const AssistantsHandlersLive = HttpApiBuilder.group(Api, "assistants", (handlers) =>
	handlers
		.handle("listAssistants", () =>
			listAssistants().pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		)
		.handle("listAgentWrites", ({ query }) =>
			listAgentWrites(query).pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		),
)
