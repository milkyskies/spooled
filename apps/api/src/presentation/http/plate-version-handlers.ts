import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { deletePlateVersionPicture } from "../../application/use-case/delete-plate-version-picture"
import { getPlateVersionPicture } from "../../application/use-case/get-plate-version-picture"
import { listPlateVersions } from "../../application/use-case/list-plate-versions"
import { putPlateVersionPicture } from "../../application/use-case/put-plate-version-picture"
import { maxPlateVersionPictureBytes } from "../../domain/models/plate-version"
import { Api } from "./api"
import { pictureResponse, readPicture } from "./picture-body"

export const PlateVersionsHandlersLive = HttpApiBuilder.group(Api, "plateVersions", (handlers) =>
	handlers
		.handle("listPlateVersions", ({ params }) =>
			listPlateVersions({ plateId: params.id }).pipe(
				Effect.catchTag("DbError", (error) => Effect.die(error)),
			),
		)
		.handle("getPlateVersionPicture", ({ params }) =>
			getPlateVersionPicture(params).pipe(
				Effect.map(pictureResponse),
				Effect.catchTag("DbError", (error) => Effect.die(error)),
			),
		)
		.handleRaw("putPlateVersionPicture", ({ params, request }) =>
			readPicture(request, maxPlateVersionPictureBytes).pipe(
				Effect.flatMap((bytes) => putPlateVersionPicture({ ...params, bytes })),
				Effect.catchTag("DbError", (error) => Effect.die(error)),
			),
		)
		.handle("deletePlateVersionPicture", ({ params }) =>
			deletePlateVersionPicture(params).pipe(
				Effect.catchTag("DbError", (error) => Effect.die(error)),
			),
		),
)
