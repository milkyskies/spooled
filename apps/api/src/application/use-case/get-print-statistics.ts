import { Effect, Schema } from "effect"
import type { PrintStatistics } from "../../domain/models/print-statistics"
import { Year } from "../../domain/models/year-report"
import type { DbError } from "../../domain/repositories/db-error"
import { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import { printStatistics } from "../../domain/services/print-statistics"

export const GetPrintStatisticsInput = Schema.Struct({
	year: Schema.optionalKey(
		Year.annotate({
			description:
				"Count only the prints started in this calendar year in Japan, such as 2026. Omit it for all time.",
		}),
	),
})
export type GetPrintStatisticsInput = typeof GetPrintStatisticsInput.Type

export const getPrintStatistics = (
	input: GetPrintStatisticsInput,
): Effect.Effect<PrintStatistics, DbError, PrintJobRepository> =>
	Effect.gen(function* () {
		const printJobs = yield* PrintJobRepository

		return printStatistics(yield* printJobs.findAll({}), input.year)
	}).pipe(Effect.withSpan("getPrintStatistics"))
