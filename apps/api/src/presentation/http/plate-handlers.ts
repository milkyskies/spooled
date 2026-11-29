import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { createPlate } from "../../application/use-case/create-plate"
import { listPlates } from "../../application/use-case/list-plates"
import { Api } from "./api"

export const PlatesHandlersLive = HttpApiBuilder.group(Api, "plates", (handlers) =>
	handlers
		.handle("listPlates", ({ query }) =>
			listPlates(query).pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		)
		.handle("createPlate", ({ payload }) =>
			createPlate(payload).pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		),
)
