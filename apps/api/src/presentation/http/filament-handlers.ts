import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { createFilament } from "../../application/use-case/create-filament"
import { listFilaments } from "../../application/use-case/list-filaments"
import { listStudioFilaments } from "../../application/use-case/list-studio-filaments"
import { updateFilament } from "../../application/use-case/update-filament"
import { Api } from "./api"
import { httpFailure } from "./http-failure"

export const FilamentsHandlersLive = HttpApiBuilder.group(Api, "filaments", (handlers) =>
	handlers
		.handle("listFilaments", () => listFilaments({}).pipe(Effect.mapError(httpFailure)))
		.handle("listStudioFilaments", () => listStudioFilaments({}).pipe(Effect.mapError(httpFailure)))
		.handle("createFilament", ({ payload }) =>
			createFilament(payload).pipe(Effect.mapError(httpFailure)),
		)
		.handle("updateFilament", ({ params, payload }) =>
			updateFilament({ ...payload, ...params }).pipe(Effect.mapError(httpFailure)),
		),
)
