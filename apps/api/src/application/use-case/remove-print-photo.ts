import { Effect, Option, Schema } from "effect"
import { PrintJobId } from "../../domain/models/print-job-id"
import type { PrintJobNotFound } from "../../domain/models/print-job-not-found"
import { PrintPhotoId } from "../../domain/models/print-photo"
import { PrintPhotoNotFound } from "../../domain/models/print-photo-not-found"
import type { DbError } from "../../domain/repositories/db-error"
import type { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import { PrintPhotoRepository } from "../../domain/repositories/print-photo-repository"
import { requirePrintJob } from "./require-print-job"

export const RemovePrintPhotoInput = Schema.Struct({ id: PrintJobId, photoId: PrintPhotoId })
export type RemovePrintPhotoInput = typeof RemovePrintPhotoInput.Type

export const removePrintPhoto = (
	input: RemovePrintPhotoInput,
): Effect.Effect<
	void,
	DbError | PrintJobNotFound | PrintPhotoNotFound,
	PrintJobRepository | PrintPhotoRepository
> =>
	Effect.gen(function* () {
		const photos = yield* PrintPhotoRepository

		yield* requirePrintJob(Option.some(input.id))

		const removed = yield* photos.remove(input.id, input.photoId)

		if (!removed) {
			return yield* new PrintPhotoNotFound({ printJobId: input.id, photoId: input.photoId })
		}
	}).pipe(Effect.withSpan("removePrintPhoto", { attributes: { "print_job.id": input.id } }))
