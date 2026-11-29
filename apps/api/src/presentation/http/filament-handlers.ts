import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { createFilament } from "../../application/use-case/create-filament"
import { listFilaments } from "../../application/use-case/list-filaments"
import { Api } from "./api"

export const FilamentsHandlersLive = HttpApiBuilder.group(Api, "filaments", (handlers) =>
	handlers
		.handle("listFilaments", () => listFilaments({}).pipe(Effect.orDie))
		.handle("createFilament", ({ payload }) =>
			createFilament(payload).pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		),
)
