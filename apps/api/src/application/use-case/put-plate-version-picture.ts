import { Effect, Option, Schema } from "effect"
import { PictureType } from "../../domain/models/design-picture"
import { PictureTooLarge } from "../../domain/models/picture-too-large"
import {
	maxPlateVersionPictureBytes,
	PlateVersionId,
	PlateVersionPicture,
} from "../../domain/models/plate-version"
import { UnsupportedPicture } from "../../domain/models/unsupported-picture"
import { PlateVersionRepository } from "../../domain/repositories/plate-version-repository"
import { pictureType } from "../../domain/services/picture-type"
import { requirePlateVersion } from "./require-plate-version"

export const PutPlateVersionPictureInput = Schema.Struct({
	id: PlateVersionId,
	bytes: Schema.Uint8Array,
})
export type PutPlateVersionPictureInput = typeof PutPlateVersionPictureInput.Type

export const putPlateVersionPicture = ({ id, bytes }: PutPlateVersionPictureInput) =>
	Effect.gen(function* () {
		const versions = yield* PlateVersionRepository

		if (bytes.length > maxPlateVersionPictureBytes) {
			return yield* new PictureTooLarge({ maxBytes: maxPlateVersionPictureBytes })
		}

		const contentType = pictureType(bytes)

		if (Option.isNone(contentType)) {
			return yield* new UnsupportedPicture({ supported: PictureType.literals })
		}

		yield* requirePlateVersion(id)
		yield* versions.putPicture(
			new PlateVersionPicture({ versionId: id, contentType: contentType.value, bytes }),
		)

		return yield* requirePlateVersion(id)
	}).pipe(Effect.withSpan("putPlateVersionPicture", { attributes: { "version.id": id } }))
