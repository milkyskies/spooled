import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { deletePlateVersionPicture } from "../../application/use-case/delete-plate-version-picture"
import { getPlateVersionPicture } from "../../application/use-case/get-plate-version-picture"
import { listPlateVersions } from "../../application/use-case/list-plate-versions"
import { putPlateVersionPicture } from "../../application/use-case/put-plate-version-picture"
import { maxPlateVersionPictureBytes } from "../../domain/models/plate-version"
import { Api } from "./api"
import { httpFailure } from "./http-failure"
import { pictureResponse, readPicture } from "./picture-body"

export const PlateVersionsHandlersLive = HttpApiBuilder.group(Api, "plateVersions", (handlers) =>
	handlers
		.handle("listPlateVersions", ({ params }) =>
			listPlateVersions({ plateId: params.id }).pipe(Effect.mapError(httpFailure)),
		)
		.handle("getPlateVersionPicture", ({ params }) =>
			getPlateVersionPicture(params).pipe(
				Effect.map(pictureResponse),
				Effect.mapError(httpFailure),
			),
		)
		.handleRaw("putPlateVersionPicture", ({ params, request }) =>
			readPicture(request, maxPlateVersionPictureBytes).pipe(
				Effect.flatMap((bytes) => putPlateVersionPicture({ ...params, bytes })),
				Effect.mapError(httpFailure),
			),
		)
		.handle("deletePlateVersionPicture", ({ params }) =>
			deletePlateVersionPicture(params).pipe(Effect.mapError(httpFailure)),
		),
)
