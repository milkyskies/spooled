import { eq } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Layer, Schema } from "effect"
import { PrintReport } from "../../domain/models/print-report"
import { PrintReportRepository } from "../../domain/repositories/print-report-repository"
import { rowReaders, wrapDbError } from "./query"
import { printReportTable } from "./schema"

const onlyRow = 1

const { first } = rowReaders(PrintReport)
const encodeReport = Schema.encodeEffect(PrintReport)

export const PrintReportRepositoryLive = Layer.effect(
	PrintReportRepository,
	Effect.gen(function* () {
		const db = yield* makeWithDefaults()

		return PrintReportRepository.of({
			find: () => first(db.select().from(printReportTable).where(eq(printReportTable.id, onlyRow))),
			save: (report) =>
				wrapDbError(
					encodeReport(report).pipe(
						Effect.flatMap((row) => {
							const values = { ...row, id: onlyRow }

							return db
								.insert(printReportTable)
								.values(values)
								.onConflictDoUpdate({ target: printReportTable.id, set: values })
						}),
						Effect.asVoid,
					),
				),
			clear: () =>
				wrapDbError(
					db.delete(printReportTable).where(eq(printReportTable.id, onlyRow)).pipe(Effect.asVoid),
				),
		})
	}),
)
