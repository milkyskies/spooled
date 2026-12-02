import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { createFilament } from "../../application/use-case/create-filament"
import { listFilaments } from "../../application/use-case/list-filaments"
import { listStudioFilaments } from "../../application/use-case/list-studio-filaments"
import { updateFilament } from "../../application/use-case/update-filament"
import { Api } from "./api"

export const FilamentsHandlersLive = HttpApiBuilder.group(Api, "filaments", (handlers) =>
	handlers
		.handle("listFilaments", () => listFilaments({}).pipe(Effect.orDie))
		.handle("listStudioFilaments", () => listStudioFilaments({}).pipe(Effect.orDie))
		.handle("createFilament", ({ payload }) =>
			createFilament(payload).pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		)
		.handle("updateFilament", ({ params, payload }) =>
			updateFilament({ ...payload, ...params }).pipe(
				Effect.catchTag("DbError", (error) => Effect.die(error)),
			),
		),
)
