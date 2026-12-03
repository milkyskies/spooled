import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { getFitted } from "../../application/use-case/get-fitted"
import { setFitted } from "../../application/use-case/set-fitted"
import { Api } from "./api"
import { httpFailure } from "./http-failure"

export const FittedHandlersLive = HttpApiBuilder.group(Api, "fitted", (handlers) =>
	handlers
		.handle("getFitted", () => getFitted().pipe(Effect.mapError(httpFailure)))
		.handle("setFitted", ({ params, payload }) =>
			setFitted({ ...payload, ...params }).pipe(Effect.mapError(httpFailure)),
		),
)
