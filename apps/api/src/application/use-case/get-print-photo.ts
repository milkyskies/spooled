import { Effect, Option, Schema } from "effect"
import { PrintJobId } from "../../domain/models/print-job-id"
import type { PrintJobNotFound } from "../../domain/models/print-job-not-found"
import { type PrintPhotoBytes, PrintPhotoId } from "../../domain/models/print-photo"
import { PrintPhotoNotFound } from "../../domain/models/print-photo-not-found"
import type { DbError } from "../../domain/repositories/db-error"
import type { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import { PrintPhotoRepository } from "../../domain/repositories/print-photo-repository"
import { requirePrintJob } from "./require-print-job"

export const GetPrintPhotoInput = Schema.Struct({ id: PrintJobId, photoId: PrintPhotoId })
export type GetPrintPhotoInput = typeof GetPrintPhotoInput.Type

export const getPrintPhoto = (
	input: GetPrintPhotoInput,
): Effect.Effect<
	PrintPhotoBytes,
	DbError | PrintJobNotFound | PrintPhotoNotFound,
	PrintJobRepository | PrintPhotoRepository
> =>
	Effect.gen(function* () {
		const photos = yield* PrintPhotoRepository

		yield* requirePrintJob(Option.some(input.id))

		const found = yield* photos.find(input.id, input.photoId)

		if (Option.isNone(found)) {
			return yield* new PrintPhotoNotFound({ printJobId: input.id, photoId: input.photoId })
		}

		return found.value
	}).pipe(Effect.withSpan("getPrintPhoto", { attributes: { "print_job.id": input.id } }))
