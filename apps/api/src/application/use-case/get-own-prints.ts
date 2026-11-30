import { Effect, Schema } from "effect"
import type { OwnPrints } from "../../domain/models/own-prints"
import { Year } from "../../domain/models/year-report"
import type { DbError } from "../../domain/repositories/db-error"
import { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import { ownPrints } from "../../domain/services/own-prints"

export const GetOwnPrintsInput = Schema.Struct({
	year: Schema.optionalKey(
		Year.annotate({
			description:
				"Count only the prints started in this calendar year in Japan, such as 2026. Omit it for all time.",
		}),
	),
})
export type GetOwnPrintsInput = typeof GetOwnPrintsInput.Type

export const getOwnPrints = (
	input: GetOwnPrintsInput,
): Effect.Effect<OwnPrints, DbError, PrintJobRepository> =>
	Effect.gen(function* () {
		const printJobs = yield* PrintJobRepository

		return ownPrints(yield* printJobs.findAll({}), input.year)
	}).pipe(Effect.withSpan("getOwnPrints"))
