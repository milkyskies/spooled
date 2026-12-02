import { Effect, type Option, Schema } from "effect"
import { PrintJobId } from "../../domain/models/print-job-id"
import type { SlicedFileInfo } from "../../domain/models/sliced-file"
import type { DbError } from "../../domain/repositories/db-error"
import { SlicedFileRepository } from "../../domain/repositories/sliced-file-repository"

export const GetPrintJobSlicedFileInput = Schema.Struct({
	id: PrintJobId.annotate({ description: "The id of the print job, from ListPrintJobs." }),
})
export type GetPrintJobSlicedFileInput = typeof GetPrintJobSlicedFileInput.Type

// None means the print is not linked to a stored file.
export const getPrintJobSlicedFile = (
	input: GetPrintJobSlicedFileInput,
): Effect.Effect<Option.Option<SlicedFileInfo>, DbError, SlicedFileRepository> =>
	Effect.gen(function* () {
		const files = yield* SlicedFileRepository

		return yield* files.findForJob(input.id)
	}).pipe(Effect.withSpan("getPrintJobSlicedFile"))
