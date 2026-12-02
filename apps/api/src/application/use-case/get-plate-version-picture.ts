import { Effect, Option, Schema } from "effect"
import { PlateVersionId } from "../../domain/models/plate-version"
import { PlateVersionPictureNotFound } from "../../domain/models/plate-version-picture-not-found"
import { PlateVersionRepository } from "../../domain/repositories/plate-version-repository"
import { requirePlateVersion } from "./require-plate-version"

export const GetPlateVersionPictureInput = Schema.Struct({ id: PlateVersionId })
export type GetPlateVersionPictureInput = typeof GetPlateVersionPictureInput.Type

export const getPlateVersionPicture = ({ id }: GetPlateVersionPictureInput) =>
	Effect.gen(function* () {
		const versions = yield* PlateVersionRepository

		yield* requirePlateVersion(id)

		const found = yield* versions.findPicture(id)

		if (Option.isNone(found)) {
			return yield* new PlateVersionPictureNotFound({ id })
		}

		return found.value
	}).pipe(Effect.withSpan("getPlateVersionPicture", { attributes: { "version.id": id } }))
