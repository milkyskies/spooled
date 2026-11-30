import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { createDesign } from "../../application/use-case/create-design"
import { deleteDesignPicture } from "../../application/use-case/delete-design-picture"
import { getDesignBySlug } from "../../application/use-case/get-design-by-slug"
import { getDesignCosts } from "../../application/use-case/get-design-costs"
import { getDesignPicture } from "../../application/use-case/get-design-picture"
import { listDesignCosts } from "../../application/use-case/list-design-costs"
import { listDesignSizes } from "../../application/use-case/list-design-sizes"
import { listDesigns } from "../../application/use-case/list-designs"
import { putDesignPicture } from "../../application/use-case/put-design-picture"
import { setDesignSizes } from "../../application/use-case/set-design-sizes"
import { updateDesign } from "../../application/use-case/update-design"
import { maxPictureBytes } from "../../domain/models/design-picture"
import { Api } from "./api"
import { pictureResponse, readPicture } from "./picture-body"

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
		)
		.handle("getDesignPicture", ({ params }) =>
			getDesignPicture(params).pipe(
				Effect.map(pictureResponse),
				Effect.catchTag("DbError", (error) => Effect.die(error)),
			),
		)
		.handleRaw("putDesignPicture", ({ params, request }) =>
			readPicture(request, maxPictureBytes).pipe(
				Effect.flatMap((bytes) => putDesignPicture({ ...params, bytes })),
				Effect.catchTag("DbError", (error) => Effect.die(error)),
			),
		)
		.handle("deleteDesignPicture", ({ params }) =>
			deleteDesignPicture(params).pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		)
		.handle("listDesignSizes", ({ params }) =>
			listDesignSizes(params).pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		)
		.handle("setDesignSizes", ({ params, payload }) =>
			setDesignSizes({ ...params, ...payload }).pipe(
				Effect.catchTag("DbError", (error) => Effect.die(error)),
			),
		)
		.handle("getDesignCosts", ({ params }) =>
			getDesignCosts(params).pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		)
		.handle("listDesignCosts", () => listDesignCosts({}).pipe(Effect.orDie)),
)
