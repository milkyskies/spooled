import { Effect, Option, Schema } from "effect"
import { maxPictureBytes, PictureType } from "../../domain/models/design-picture"
import { PictureTooLarge } from "../../domain/models/picture-too-large"
import { PrintJobId } from "../../domain/models/print-job-id"
import type { PrintJobNotFound } from "../../domain/models/print-job-not-found"
import {
	maxPrintPhotos,
	type PrintPhoto,
	PrintPhotoBytes,
	PrintPhotoId,
} from "../../domain/models/print-photo"
import { TooManyPrintPhotos } from "../../domain/models/too-many-print-photos"
import { UnsupportedPicture } from "../../domain/models/unsupported-picture"
import type { DbError } from "../../domain/repositories/db-error"
import type { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import { PrintPhotoRepository } from "../../domain/repositories/print-photo-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { IdGenerator } from "../../domain/services/id-generator"
import { pictureType } from "../../domain/services/picture-type"
import { requirePrintJob } from "./require-print-job"

export const AddPrintPhotoInput = Schema.Struct({
	id: PrintJobId,
	bytes: Schema.Uint8Array,
})
export type AddPrintPhotoInput = typeof AddPrintPhotoInput.Type

export const addPrintPhoto = (
	input: AddPrintPhotoInput,
): Effect.Effect<
	PrintPhoto,
	DbError | PrintJobNotFound | PictureTooLarge | UnsupportedPicture | TooManyPrintPhotos,
	PrintJobRepository | PrintPhotoRepository | Transactor | IdGenerator
> =>
	Effect.gen(function* () {
		const photos = yield* PrintPhotoRepository
		const transactor = yield* Transactor
		const ids = yield* IdGenerator
		const { bytes } = input

		if (bytes.length > maxPictureBytes) {
			return yield* new PictureTooLarge({ maxBytes: maxPictureBytes })
		}

		const contentType = pictureType(bytes)

		if (Option.isNone(contentType)) {
			return yield* new UnsupportedPicture({ supported: PictureType.literals })
		}

		yield* requirePrintJob(Option.some(input.id))

		const photo = new PrintPhotoBytes({
			id: PrintPhotoId.make(yield* ids.nextId()),
			printJobId: input.id,
			contentType: contentType.value,
			bytes,
		})

		return yield* transactor.run(
			Effect.gen(function* () {
				yield* photos.lock(input.id)

				if ((yield* photos.count(input.id)) >= maxPrintPhotos) {
					return yield* new TooManyPrintPhotos({ printJobId: input.id, maxPhotos: maxPrintPhotos })
				}

				return yield* photos.add(photo)
			}),
		)
	}).pipe(Effect.withSpan("addPrintPhoto", { attributes: { "print_job.id": input.id } }))
