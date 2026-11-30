import { DateTime, Effect, Option, Schema } from "effect"
import { type PrintJobDetail, PrintJobId, PrintPurpose } from "../../domain/models/print-job"
import { PrintJobNotFound } from "../../domain/models/print-job-not-found"
import { StockMovementId } from "../../domain/models/stock"
import { DbError } from "../../domain/repositories/db-error"
import { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import { QueueRepository } from "../../domain/repositories/queue-repository"
import type { SettingRepository } from "../../domain/repositories/setting-repository"
import { StockRepository } from "../../domain/repositories/stock-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { IdGenerator } from "../../domain/services/id-generator"
import { withCosts } from "../../domain/services/job-cost"
import { stockCorrections } from "../../domain/services/print-job-stock"
import { getSettings } from "./get-settings"

export const UpdatePrintJobChanges = Schema.Struct({
	purpose: PrintPurpose,
})

export const UpdatePrintJobInput = Schema.Struct({
	id: PrintJobId,
	...UpdatePrintJobChanges.fields,
})
export type UpdatePrintJobInput = typeof UpdatePrintJobInput.Type

// Runs inside one transaction. The queue lock keeps a run being recorded from counting plate runs while one changes purpose, and the row lock keeps two changes of one job apart.
const changePurpose = ({ id, purpose }: UpdatePrintJobInput) =>
	Effect.gen(function* () {
		const printJobs = yield* PrintJobRepository
		const queue = yield* QueueRepository
		const stock = yield* StockRepository
		const ids = yield* IdGenerator

		yield* queue.lock()

		const found = yield* printJobs.findForUpdate(id)

		if (Option.isNone(found)) {
			return yield* new PrintJobNotFound({ id })
		}

		const job = found.value

		// An unchanged purpose moves nothing, so an old job keeps the movements it was recorded with.
		if (job.purpose === purpose) return job

		const printed = yield* stock.findMovements({ printJobId: id, reason: "printed" })
		const at = DateTime.toDateUtc(yield* DateTime.now)
		const corrections = yield* Effect.forEach(
			stockCorrections({ purpose, outputs: job.outputs }, printed),
			(correction) =>
				ids.nextId().pipe(
					Effect.map((movementId) => ({
						...correction,
						id: StockMovementId.make(movementId),
						reason: "printed" as const,
						printJobId: Option.some(id),
						orderId: Option.none(),
						at,
						notes: Option.some(`The job's purpose changed from ${job.purpose} to ${purpose}.`),
					})),
				),
		)

		yield* stock.insert(corrections)
		yield* printJobs.setPurpose(id, purpose)

		const changed = yield* printJobs.findById(id)

		if (Option.isNone(changed)) {
			return yield* new DbError({ cause: "the changed print job could not be read back" })
		}

		return changed.value
	})

export const updatePrintJob = (
	input: UpdatePrintJobInput,
): Effect.Effect<
	PrintJobDetail,
	DbError | PrintJobNotFound,
	| PrintJobRepository
	| QueueRepository
	| StockRepository
	| SettingRepository
	| Transactor
	| IdGenerator
> =>
	Effect.gen(function* () {
		const transactor = yield* Transactor
		const changed = yield* transactor.run(changePurpose(input))
		const settings = yield* getSettings({})

		return withCosts(changed, settings)
	}).pipe(
		Effect.withSpan("updatePrintJob", {
			attributes: { "print_job.id": input.id, "print_job.purpose": input.purpose },
		}),
	)
