import { Effect, Option, Schema } from "effect"
import type { PrintJobDetail } from "../../domain/models/print-job"
import { PrintJobId } from "../../domain/models/print-job-id"
import { PrintJobNotFound } from "../../domain/models/print-job-not-found"
import type { DbError } from "../../domain/repositories/db-error"
import { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import type { SettingRepository } from "../../domain/repositories/setting-repository"
import { withCosts } from "../../domain/services/job-cost"
import { getSettings } from "./get-settings"

export const GetPrintJobInput = Schema.Struct({
	id: PrintJobId,
})
export type GetPrintJobInput = typeof GetPrintJobInput.Type

export const getPrintJob = (
	input: GetPrintJobInput,
): Effect.Effect<
	PrintJobDetail,
	DbError | PrintJobNotFound,
	PrintJobRepository | SettingRepository
> =>
	Effect.gen(function* () {
		const printJobs = yield* PrintJobRepository
		const found = yield* printJobs.findById(input.id)

		if (Option.isNone(found)) {
			return yield* new PrintJobNotFound({ id: input.id })
		}

		const settings = yield* getSettings({})

		return withCosts(found.value, settings)
	}).pipe(Effect.withSpan("getPrintJob", { attributes: { "print_job.id": input.id } }))
