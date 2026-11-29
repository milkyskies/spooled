import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { createDesign } from "../../application/use-case/create-design"
import { getDesignBySlug } from "../../application/use-case/get-design-by-slug"
import { listDesigns } from "../../application/use-case/list-designs"
import { updateDesign } from "../../application/use-case/update-design"
import { Api } from "./api"

// DbError is infrastructure-only and absent from the API contract, so each handler turns it into a defect (500) here.
export const DesignsHandlersLive = HttpApiBuilder.group(Api, "designs", (handlers) =>
	handlers
		.handle("listDesigns", () => listDesigns({}).pipe(Effect.orDie))
		.handle("getDesignBySlug", ({ params }) =>
			getDesignBySlug(params).pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		)
		.handle("createDesign", ({ payload }) =>
			createDesign(payload).pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		)
		.handle("updateDesign", ({ params, payload }) =>
			updateDesign({ ...payload, ...params }).pipe(
				Effect.catchTag("DbError", (error) => Effect.die(error)),
			),
		),
)
