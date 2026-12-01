import { desc, eq } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Layer, Schema } from "effect"
import { PrintJobEdit } from "../../domain/models/print-job-edit"
import type { PrintJobId } from "../../domain/models/print-job-id"
import { PrintJobEditRepository } from "../../domain/repositories/print-job-edit-repository"
import { rowReaders, wrapDbError } from "./query"
import { printJobEditTable } from "./schema"

const edits = rowReaders(PrintJobEdit)
const encode = Schema.encodeEffect(PrintJobEdit)

export const PrintJobEditRepositoryLive = Layer.effect(
	PrintJobEditRepository,
	Effect.gen(function* () {
		const db = yield* makeWithDefaults()

		const findByPrintJob = (printJobId: PrintJobId) =>
			edits.many(
				db
					.select()
					.from(printJobEditTable)
					.where(eq(printJobEditTable.printJobId, printJobId))
					.orderBy(desc(printJobEditTable.at), desc(printJobEditTable.id)),
			)

		const insert = (edit: PrintJobEdit) =>
			wrapDbError(
				encode(edit).pipe(
					Effect.flatMap((row) => db.insert(printJobEditTable).values(row)),
					Effect.asVoid,
				),
			)

		return PrintJobEditRepository.of({ findByPrintJob, insert })
	}),
)
