import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { checkStudio } from "../../application/use-case/check-studio"
import { getCommand, submitCommand } from "../../application/use-case/submit-command"
import { Api } from "./api"

export const DriverHandlersLive = HttpApiBuilder.group(Api, "driver", (handlers) =>
	handlers
		.handle("health", () => checkStudio.pipe(Effect.orDie))
		.handle("submitCommand", ({ payload }) => submitCommand(payload))
		.handle("getCommand", ({ params }) => getCommand(params.id)),
)
