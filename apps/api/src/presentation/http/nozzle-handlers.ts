import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { createNozzle } from "../../application/use-case/create-nozzle"
import { listNozzles } from "../../application/use-case/list-nozzles"
import { updateNozzle } from "../../application/use-case/update-nozzle"
import { Api } from "./api"

export const NozzlesHandlersLive = HttpApiBuilder.group(Api, "nozzles", (handlers) =>
	handlers
		.handle("listNozzles", () => listNozzles().pipe(Effect.orDie))
		.handle("createNozzle", ({ payload }) =>
			createNozzle(payload).pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		)
		.handle("updateNozzle", ({ params, payload }) =>
			updateNozzle({ ...payload, ...params }).pipe(
				Effect.catchTag("DbError", (error) => Effect.die(error)),
			),
		),
)
