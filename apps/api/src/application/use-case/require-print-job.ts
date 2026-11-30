import { Effect, Option } from "effect"
import type { PrintJobId } from "../../domain/models/print-job-id"
import { PrintJobNotFound } from "../../domain/models/print-job-not-found"
import { PrintJobRepository } from "../../domain/repositories/print-job-repository"

export const requirePrintJob = (id: Option.Option<PrintJobId>) =>
	Effect.gen(function* () {
		if (Option.isNone(id)) return

		const printJobs = yield* PrintJobRepository
		const found = yield* printJobs.findById(id.value)

		if (Option.isNone(found)) {
			return yield* new PrintJobNotFound({ id: id.value })
		}
	})
