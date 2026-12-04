import { Effect, Option, Schema } from "effect"
import { PlateId } from "../../domain/models/plate-id"
import { PlatePictureNotFound } from "../../domain/models/plate-picture-not-found"
import type { SlicedFileId } from "../../domain/models/sliced-file"
import type { DbError } from "../../domain/repositories/db-error"
import { SlicedFileRepository } from "../../domain/repositories/sliced-file-repository"
import { readPlatePicture } from "../../domain/services/plate-picture"

export const GetPlatePictureInput = Schema.Struct({ plateId: PlateId })
export type GetPlatePictureInput = typeof GetPlatePictureInput.Type

export type KeptPlatePicture = {
	readonly fileId: SlicedFileId
	readonly plateNumber: number
	readonly png: Uint8Array
}

export const getPlatePicture = ({
	plateId,
}: GetPlatePictureInput): Effect.Effect<
	KeptPlatePicture,
	DbError | PlatePictureNotFound,
	SlicedFileRepository
> =>
	Effect.gen(function* () {
		const files = yield* SlicedFileRepository
		const newest = (yield* files.findForPlate(plateId))[0]

		if (newest === undefined) return yield* new PlatePictureNotFound({ plateId })

		const file = yield* files.find(newest.id)
		const picture = Option.flatMap(file, ({ bytes }) => readPlatePicture(bytes))

		if (Option.isNone(picture)) return yield* new PlatePictureNotFound({ plateId })

		return { fileId: newest.id, ...picture.value }
	}).pipe(Effect.withSpan("getPlatePicture", { attributes: { "plate.id": plateId } }))
