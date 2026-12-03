import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { createPlate } from "../../application/use-case/create-plate"
import { deletePlate } from "../../application/use-case/delete-plate"
import { listPlates } from "../../application/use-case/list-plates"
import { updatePlate } from "../../application/use-case/update-plate"
import { Api } from "./api"
import { httpFailure } from "./http-failure"

export const PlatesHandlersLive = HttpApiBuilder.group(Api, "plates", (handlers) =>
	handlers
		.handle("listPlates", ({ query }) => listPlates(query).pipe(Effect.mapError(httpFailure)))
		.handle("createPlate", ({ payload }) => createPlate(payload).pipe(Effect.mapError(httpFailure)))
		.handle("updatePlate", ({ params, payload }) =>
			updatePlate({ ...payload, ...params }).pipe(Effect.mapError(httpFailure)),
		)
		.handle("deletePlate", ({ params }) => deletePlate(params).pipe(Effect.mapError(httpFailure))),
)
