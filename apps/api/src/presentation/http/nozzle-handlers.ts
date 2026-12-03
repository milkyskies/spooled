import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { createNozzle } from "../../application/use-case/create-nozzle"
import { listNozzles } from "../../application/use-case/list-nozzles"
import { updateNozzle } from "../../application/use-case/update-nozzle"
import { Api } from "./api"
import { httpFailure } from "./http-failure"

export const NozzlesHandlersLive = HttpApiBuilder.group(Api, "nozzles", (handlers) =>
	handlers
		.handle("listNozzles", () => listNozzles().pipe(Effect.mapError(httpFailure)))
		.handle("createNozzle", ({ payload }) =>
			createNozzle(payload).pipe(Effect.mapError(httpFailure)),
		)
		.handle("updateNozzle", ({ params, payload }) =>
			updateNozzle({ ...payload, ...params }).pipe(Effect.mapError(httpFailure)),
		),
)
