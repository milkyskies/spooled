import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { getFitted } from "../../application/use-case/get-fitted"
import { setFitted } from "../../application/use-case/set-fitted"
import { Api } from "./api"

export const FittedHandlersLive = HttpApiBuilder.group(Api, "fitted", (handlers) =>
	handlers
		.handle("getFitted", () => getFitted().pipe(Effect.orDie))
		.handle("setFitted", ({ params, payload }) =>
			setFitted({ ...payload, ...params }).pipe(
				Effect.catchTag("DbError", (error) => Effect.die(error)),
			),
		),
)
