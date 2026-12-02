import { Effect, Option, Schema } from "effect"
import type { PrintJobEdit } from "../../domain/models/print-job-edit"
import { PrintJobId } from "../../domain/models/print-job-id"
import type { PrintJobNotFound } from "../../domain/models/print-job-not-found"
import type { DbError } from "../../domain/repositories/db-error"
import { PrintJobEditRepository } from "../../domain/repositories/print-job-edit-repository"
import type { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import { requirePrintJob } from "./require-print-job"

export const ListPrintJobEditsInput = Schema.Struct({
	id: PrintJobId,
})
export type ListPrintJobEditsInput = typeof ListPrintJobEditsInput.Type

export const listPrintJobEdits = (
	input: ListPrintJobEditsInput,
): Effect.Effect<
	ReadonlyArray<PrintJobEdit>,
	DbError | PrintJobNotFound,
	PrintJobRepository | PrintJobEditRepository
> =>
	Effect.gen(function* () {
		const edits = yield* PrintJobEditRepository

		yield* requirePrintJob(Option.some(input.id))

		return yield* edits.findByPrintJob(input.id)
	}).pipe(Effect.withSpan("listPrintJobEdits", { attributes: { "print_job.id": input.id } }))
