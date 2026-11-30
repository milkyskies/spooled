import { DateTime, Effect, Option, Schema } from "effect"
import type { BedNotFound } from "../../domain/models/bed-not-found"
import type { NozzleDoesNotFit } from "../../domain/models/nozzle-does-not-fit"
import type { NozzleNotFound } from "../../domain/models/nozzle-not-found"
import {
	type PrintJobDetail,
	type PrintJobRecord,
	PrintPurpose,
} from "../../domain/models/print-job"
import { PrintJobId } from "../../domain/models/print-job-id"
import { PrintJobNotFound } from "../../domain/models/print-job-not-found"
import { StockMovementId } from "../../domain/models/stock"
import { BedKey, NozzleKey } from "../../domain/models/values"
import type { BedRepository } from "../../domain/repositories/bed-repository"
import { DbError } from "../../domain/repositories/db-error"
import type { NozzleRepository } from "../../domain/repositories/nozzle-repository"
import { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import { QueueRepository } from "../../domain/repositories/queue-repository"
import type { SettingRepository } from "../../domain/repositories/setting-repository"
import { StockRepository } from "../../domain/repositories/stock-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { IdGenerator } from "../../domain/services/id-generator"
import { withCosts } from "../../domain/services/job-cost"
import { stockCorrections } from "../../domain/services/print-job-stock"
import { getSettings } from "./get-settings"
import { resolvePrintBed, resolvePrintNozzle } from "./resolve-print-setup"

export const UpdatePrintJobChanges = Schema.Struct({
	purpose: Schema.optionalKey(PrintPurpose),
	leftNozzleKey: Schema.optionalKey(
		Schema.OptionFromNullOr(
			NozzleKey.annotate({
				description:
					"The key of the nozzle that was on the left, the direct drive, when the print started. Omit to keep the current one. Pass null when it is unknown.",
			}),
		),
	),
	rightNozzleKey: Schema.optionalKey(
		Schema.OptionFromNullOr(
			NozzleKey.annotate({
				description:
					"The key of the nozzle that was on the right, the bowden, when the print started. Omit to keep the current one. Pass null when it is unknown.",
			}),
		),
	),
	bedKey: Schema.optionalKey(
		Schema.OptionFromNullOr(
			BedKey.annotate({
				description:
					"The key of the build plate that was on the printer when the print started. Omit to keep the current one. Pass null when it is unknown.",
			}),
		),
	),
})

export const UpdatePrintJobInput = Schema.Struct({
	id: PrintJobId,
	...UpdatePrintJobChanges.fields,
})
export type UpdatePrintJobInput = typeof UpdatePrintJobInput.Type

const correctStock = (job: PrintJobRecord, purpose: PrintPurpose) =>
	Effect.gen(function* () {
		const stock = yield* StockRepository
		const ids = yield* IdGenerator
		const printed = yield* stock.findMovements({ printJobId: job.id, reason: "printed" })
		const at = DateTime.toDateUtc(yield* DateTime.now)
		const corrections = yield* Effect.forEach(
			stockCorrections({ purpose, outputs: job.outputs }, printed),
			(correction) =>
				ids.nextId().pipe(
					Effect.map((movementId) => ({
						...correction,
						id: StockMovementId.make(movementId),
						reason: "printed" as const,
						printJobId: Option.some(job.id),
						orderId: Option.none(),
						at,
						notes: Option.some(`The job's purpose changed from ${job.purpose} to ${purpose}.`),
					})),
				),
		)

		yield* stock.insert(corrections)
	})

const setupPatch = (input: UpdatePrintJobInput) =>
	Effect.gen(function* () {
		const { leftNozzleKey, rightNozzleKey, bedKey } = input

		return {
			...(leftNozzleKey === undefined
				? {}
				: { leftNozzleId: yield* resolvePrintNozzle("left-nozzle", leftNozzleKey) }),
			...(rightNozzleKey === undefined
				? {}
				: { rightNozzleId: yield* resolvePrintNozzle("right-nozzle", rightNozzleKey) }),
			...(bedKey === undefined ? {} : { bedId: yield* resolvePrintBed(bedKey) }),
		}
	})

// Runs inside one transaction. The queue lock keeps a run being recorded from counting plate runs while one changes purpose, and the row lock keeps two changes of one job apart.
const change = (input: UpdatePrintJobInput) =>
	Effect.gen(function* () {
		const printJobs = yield* PrintJobRepository
		const queue = yield* QueueRepository
		const { id } = input

		yield* queue.lock()

		const found = yield* printJobs.findForUpdate(id)

		if (Option.isNone(found)) {
			return yield* new PrintJobNotFound({ id })
		}

		const job = found.value
		const purpose = input.purpose ?? job.purpose
		const setup = yield* setupPatch(input)

		// An unchanged purpose moves nothing, so an old job keeps the movements it was recorded with.
		if (purpose !== job.purpose) yield* correctStock(job, purpose)

		if (purpose === job.purpose && Object.keys(setup).length === 0) return job

		yield* printJobs.update(id, { purpose, ...setup })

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
	DbError | PrintJobNotFound | NozzleNotFound | NozzleDoesNotFit | BedNotFound,
	| PrintJobRepository
	| QueueRepository
	| StockRepository
	| SettingRepository
	| NozzleRepository
	| BedRepository
	| Transactor
	| IdGenerator
> =>
	Effect.gen(function* () {
		const transactor = yield* Transactor
		const changed = yield* transactor.run(change(input))
		const settings = yield* getSettings({})

		return withCosts(changed, settings)
	}).pipe(Effect.withSpan("updatePrintJob", { attributes: { "print_job.id": input.id } }))
