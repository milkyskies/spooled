import { Effect, Schema } from "effect"
import type { DesignNotFound } from "../../domain/models/design-not-found"
import { type PrintJobDetail, PrintOutcome, PrintPurpose } from "../../domain/models/print-job"
import { Moment, Slug } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import type { DesignRepository } from "../../domain/repositories/design-repository"
import { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import type { SettingRepository } from "../../domain/repositories/setting-repository"
import { withCosts } from "../../domain/services/job-cost"
import { getDesignBySlug } from "./get-design-by-slug"
import { getSettings } from "./get-settings"

export const ListPrintJobsInput = Schema.Struct({
	designSlug: Schema.optionalKey(Slug),
	outcome: Schema.optionalKey(PrintOutcome),
	purpose: Schema.optionalKey(PrintPurpose),
	startedFrom: Schema.optionalKey(Moment),
	startedBefore: Schema.optionalKey(Moment),
	needsReview: Schema.optionalKey(Schema.Boolean),
})
export type ListPrintJobsInput = typeof ListPrintJobsInput.Type

export const listPrintJobs = (
	input: ListPrintJobsInput,
): Effect.Effect<
	ReadonlyArray<PrintJobDetail>,
	DbError | DesignNotFound,
	DesignRepository | PrintJobRepository | SettingRepository
> =>
	Effect.gen(function* () {
		const printJobs = yield* PrintJobRepository
		const settings = yield* getSettings({})
		const { designSlug, ...filter } = input

		if (designSlug === undefined) {
			const found = yield* printJobs.findAll(filter)

			return found.map((job) => withCosts(job, settings))
		}

		const design = yield* getDesignBySlug({ slug: designSlug })
		const found = yield* printJobs.findAll({ ...filter, designId: design.id })

		return found.map((job) => withCosts(job, settings))
	}).pipe(Effect.withSpan("listPrintJobs"))
