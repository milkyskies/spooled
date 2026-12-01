import { eq, sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Layer } from "effect"
import type { PrintJobId } from "../../domain/models/print-job-id"
import { SpoolCharge } from "../../domain/models/spool-charge"
import { SpoolChargeRepository } from "../../domain/repositories/spool-charge-repository"
import { rowReaders, wrapDbError } from "./query"
import { printJobSpoolChargeTable } from "./schema"

const charges = rowReaders(SpoolCharge)

export const SpoolChargeRepositoryLive = Layer.effect(
	SpoolChargeRepository,
	Effect.gen(function* () {
		const db = yield* makeWithDefaults()

		const findByPrintJob = (printJobId: PrintJobId) =>
			charges.many(
				db
					.select()
					.from(printJobSpoolChargeTable)
					.where(eq(printJobSpoolChargeTable.printJobId, printJobId)),
			)

		const save = (printJobId: PrintJobId, saved: ReadonlyArray<SpoolCharge>) =>
			wrapDbError(
				Effect.forEach(
					saved,
					({ spoolId, takenGrams, ceilingGrams }) =>
						db
							.insert(printJobSpoolChargeTable)
							.values({ printJobId, spoolId, takenGrams, ceilingGrams })
							.onConflictDoUpdate({
								target: [printJobSpoolChargeTable.printJobId, printJobSpoolChargeTable.spoolId],
								set: { takenGrams, ceilingGrams, updatedAt: sql`now()` },
							}),
					{ discard: true },
				),
			)

		return SpoolChargeRepository.of({ findByPrintJob, save })
	}),
)
