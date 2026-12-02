import { Effect, Option, Schema } from "effect"
import { PrintJobId } from "../../domain/models/print-job-id"
import type { PrintJobNotFound } from "../../domain/models/print-job-not-found"
import type { PrintPhoto } from "../../domain/models/print-photo"
import type { DbError } from "../../domain/repositories/db-error"
import type { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import { PrintPhotoRepository } from "../../domain/repositories/print-photo-repository"
import { requirePrintJob } from "./require-print-job"

export const ListPrintPhotosInput = Schema.Struct({ id: PrintJobId })
export type ListPrintPhotosInput = typeof ListPrintPhotosInput.Type

export const listPrintPhotos = (
	input: ListPrintPhotosInput,
): Effect.Effect<
	ReadonlyArray<PrintPhoto>,
	DbError | PrintJobNotFound,
	PrintJobRepository | PrintPhotoRepository
> =>
	Effect.gen(function* () {
		const photos = yield* PrintPhotoRepository

		yield* requirePrintJob(Option.some(input.id))

		return yield* photos.list(input.id)
	}).pipe(Effect.withSpan("listPrintPhotos", { attributes: { "print_job.id": input.id } }))
