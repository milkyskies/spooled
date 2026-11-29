import { Effect, Option, Schema } from "effect"
import { type PrintJobDetail, PrintJobId } from "../../domain/models/print-job"
import { PrintJobNotFound } from "../../domain/models/print-job-not-found"
import type { DbError } from "../../domain/repositories/db-error"
import { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import { withFilamentCost } from "../../domain/services/filament-cost"

export const GetPrintJobInput = Schema.Struct({
	id: PrintJobId,
})
export type GetPrintJobInput = typeof GetPrintJobInput.Type

export const getPrintJob = (
	input: GetPrintJobInput,
): Effect.Effect<PrintJobDetail, DbError | PrintJobNotFound, PrintJobRepository> =>
	Effect.gen(function* () {
		const printJobs = yield* PrintJobRepository
		const found = yield* printJobs.findById(input.id)

		if (Option.isNone(found)) {
			return yield* new PrintJobNotFound({ id: input.id })
		}

		return withFilamentCost(found.value)
	}).pipe(Effect.withSpan("getPrintJob", { attributes: { "print_job.id": input.id } }))
