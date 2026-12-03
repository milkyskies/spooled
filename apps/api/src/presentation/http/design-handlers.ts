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
import { httpFailure } from "./http-failure"
import { pictureResponse, readPicture } from "./picture-body"

// DbError is infrastructure-only and absent from the API contract, so each handler turns it into a defect (500) here.
export const DesignsHandlersLive = HttpApiBuilder.group(Api, "designs", (handlers) =>
	handlers
		.handle("listDesigns", () => listDesigns({}).pipe(Effect.mapError(httpFailure)))
		.handle("getDesignBySlug", ({ params }) =>
			getDesignBySlug(params).pipe(Effect.mapError(httpFailure)),
		)
		.handle("createDesign", ({ payload }) =>
			createDesign(payload).pipe(Effect.mapError(httpFailure)),
		)
		.handle("updateDesign", ({ params, payload }) =>
			updateDesign({ ...payload, ...params }).pipe(Effect.mapError(httpFailure)),
		)
		.handle("getDesignPicture", ({ params }) =>
			getDesignPicture(params).pipe(Effect.map(pictureResponse), Effect.mapError(httpFailure)),
		)
		.handleRaw("putDesignPicture", ({ params, request }) =>
			readPicture(request, maxPictureBytes).pipe(
				Effect.flatMap((bytes) => putDesignPicture({ ...params, bytes })),
				Effect.mapError(httpFailure),
			),
		)
		.handle("deleteDesignPicture", ({ params }) =>
			deleteDesignPicture(params).pipe(Effect.mapError(httpFailure)),
		)
		.handle("listDesignSizes", ({ params }) =>
			listDesignSizes(params).pipe(Effect.mapError(httpFailure)),
		)
		.handle("setDesignSizes", ({ params, payload }) =>
			setDesignSizes({ ...params, ...payload }).pipe(Effect.mapError(httpFailure)),
		)
		.handle("getDesignCosts", ({ params }) =>
			getDesignCosts(params).pipe(Effect.mapError(httpFailure)),
		)
		.handle("listDesignCosts", () => listDesignCosts({}).pipe(Effect.mapError(httpFailure))),
)
