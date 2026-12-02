import { Effect, Schema } from "effect"
import { PlateVersionId } from "../../domain/models/plate-version"
import { PlateVersionPictureNotFound } from "../../domain/models/plate-version-picture-not-found"
import { PlateVersionRepository } from "../../domain/repositories/plate-version-repository"
import { requirePlateVersion } from "./require-plate-version"

export const DeletePlateVersionPictureInput = Schema.Struct({ id: PlateVersionId })
export type DeletePlateVersionPictureInput = typeof DeletePlateVersionPictureInput.Type

export const deletePlateVersionPicture = ({ id }: DeletePlateVersionPictureInput) =>
	Effect.gen(function* () {
		const versions = yield* PlateVersionRepository

		yield* requirePlateVersion(id)

		const removed = yield* versions.removePicture(id)

		if (!removed) {
			return yield* new PlateVersionPictureNotFound({ id })
		}

		return yield* requirePlateVersion(id)
	}).pipe(Effect.withSpan("deletePlateVersionPicture", { attributes: { "version.id": id } }))
