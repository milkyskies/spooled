import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { createBed } from "../../application/use-case/create-bed"
import { listBeds } from "../../application/use-case/list-beds"
import { updateBed } from "../../application/use-case/update-bed"
import { Api } from "./api"

export const BedsHandlersLive = HttpApiBuilder.group(Api, "beds", (handlers) =>
	handlers
		.handle("listBeds", () => listBeds().pipe(Effect.orDie))
		.handle("createBed", ({ payload }) =>
			createBed(payload).pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		)
		.handle("updateBed", ({ params, payload }) =>
			updateBed({ ...payload, ...params }).pipe(
				Effect.catchTag("DbError", (error) => Effect.die(error)),
			),
		),
)
