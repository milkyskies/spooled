import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { createBed } from "../../application/use-case/create-bed"
import { listBeds } from "../../application/use-case/list-beds"
import { updateBed } from "../../application/use-case/update-bed"
import { Api } from "./api"
import { httpFailure } from "./http-failure"

export const BedsHandlersLive = HttpApiBuilder.group(Api, "beds", (handlers) =>
	handlers
		.handle("listBeds", () => listBeds().pipe(Effect.mapError(httpFailure)))
		.handle("createBed", ({ payload }) => createBed(payload).pipe(Effect.mapError(httpFailure)))
		.handle("updateBed", ({ params, payload }) =>
			updateBed({ ...payload, ...params }).pipe(Effect.mapError(httpFailure)),
		),
)
