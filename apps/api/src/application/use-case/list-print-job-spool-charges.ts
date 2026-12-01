import { Effect, Option, Schema } from "effect"
import { PrintJobId } from "../../domain/models/print-job-id"
import type { PrintJobNotFound } from "../../domain/models/print-job-not-found"
import type { SpoolCharge } from "../../domain/models/spool-charge"
import type { DbError } from "../../domain/repositories/db-error"
import type { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import { SpoolChargeRepository } from "../../domain/repositories/spool-charge-repository"
import { requirePrintJob } from "./require-print-job"

export const ListPrintJobSpoolChargesInput = Schema.Struct({
	id: PrintJobId,
})
export type ListPrintJobSpoolChargesInput = typeof ListPrintJobSpoolChargesInput.Type

export const listPrintJobSpoolCharges = (
	input: ListPrintJobSpoolChargesInput,
): Effect.Effect<
	ReadonlyArray<SpoolCharge>,
	DbError | PrintJobNotFound,
	PrintJobRepository | SpoolChargeRepository
> =>
	Effect.gen(function* () {
		const charges = yield* SpoolChargeRepository

		yield* requirePrintJob(Option.some(input.id))

		return yield* charges.findByPrintJob(input.id)
	}).pipe(Effect.withSpan("listPrintJobSpoolCharges", { attributes: { "print_job.id": input.id } }))
