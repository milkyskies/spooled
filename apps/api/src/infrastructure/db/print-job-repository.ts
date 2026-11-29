import { and, asc, desc, eq, getColumns, gte, inArray, lt, type SQL } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Layer, Option, Schema, Struct } from "effect"
import {
	type PrinterJobId,
	PrintJob,
	PrintJobFilament,
	PrintJobId,
	PrintJobOutput,
	PrintJobRecord,
} from "../../domain/models/print-job"
import { Slug } from "../../domain/models/values"
import {
	type NewPrintJob,
	type NewPrintJobFilament,
	type NewPrintJobOutput,
	type PrintJobFilter,
	PrintJobRepository,
} from "../../domain/repositories/print-job-repository"
import { rowReaders, wrapDbError } from "./query"
import {
	designTable,
	filamentTable,
	printJobFilamentTable,
	printJobOutputTable,
	printJobTable,
	productTable,
	spoolTable,
} from "./schema"

const jobs = rowReaders(
	Schema.Struct({ ...PrintJob.fields, designSlug: Schema.OptionFromNullOr(Slug) }),
)
const jobFilaments = rowReaders(
	Schema.Struct({ printJobId: PrintJobId, ...PrintJobFilament.fields }),
)
const jobOutputs = rowReaders(Schema.Struct({ printJobId: PrintJobId, ...PrintJobOutput.fields }))

export const PrintJobRepositoryLive = Layer.effect(
	PrintJobRepository,
	Effect.gen(function* () {
		const db = yield* makeWithDefaults()

		const findWhere = (condition: SQL | undefined) =>
			Effect.gen(function* () {
				const found = yield* jobs.many(
					db
						.select({ ...getColumns(printJobTable), designSlug: designTable.slug })
						.from(printJobTable)
						.leftJoin(designTable, eq(printJobTable.designId, designTable.id))
						.where(condition)
						.orderBy(desc(printJobTable.startedAt), desc(printJobTable.id)),
				)
				const ids = found.map((job) => job.id)

				const filaments = yield* jobFilaments.many(
					db
						.select({
							printJobId: printJobFilamentTable.printJobId,
							spoolId: printJobFilamentTable.spoolId,
							filamentKey: filamentTable.key,
							grams: printJobFilamentTable.grams,
							spoolPriceYen: spoolTable.priceYen,
							spoolNetGrams: spoolTable.netGrams,
						})
						.from(printJobFilamentTable)
						.innerJoin(spoolTable, eq(printJobFilamentTable.spoolId, spoolTable.id))
						.innerJoin(filamentTable, eq(spoolTable.filamentId, filamentTable.id))
						.where(inArray(printJobFilamentTable.printJobId, ids))
						.orderBy(asc(filamentTable.key), asc(spoolTable.id)),
				)
				const outputs = yield* jobOutputs.many(
					db
						.select({
							printJobId: printJobOutputTable.printJobId,
							productId: printJobOutputTable.productId,
							productSku: productTable.sku,
							quantity: printJobOutputTable.quantity,
						})
						.from(printJobOutputTable)
						.innerJoin(productTable, eq(printJobOutputTable.productId, productTable.id))
						.where(inArray(printJobOutputTable.printJobId, ids))
						.orderBy(asc(productTable.sku)),
				)

				return found.map(
					(job) =>
						new PrintJobRecord({
							...job,
							filaments: filaments
								.filter((filament) => filament.printJobId === job.id)
								.map(Struct.omit(["printJobId"])),
							outputs: outputs
								.filter((output) => output.printJobId === job.id)
								.map(Struct.omit(["printJobId"])),
						}),
				)
			})

		const findAll = (filter: PrintJobFilter) =>
			findWhere(
				and(
					filter.designId && eq(printJobTable.designId, filter.designId),
					filter.outcome && eq(printJobTable.outcome, filter.outcome),
					filter.purpose && eq(printJobTable.purpose, filter.purpose),
					filter.startedFrom && gte(printJobTable.startedAt, filter.startedFrom),
					filter.startedBefore && lt(printJobTable.startedAt, filter.startedBefore),
					filter.needsReview === undefined
						? undefined
						: eq(printJobTable.needsReview, filter.needsReview),
				),
			)

		const findById = (id: PrintJobId) =>
			findWhere(eq(printJobTable.id, id)).pipe(
				Effect.map((found) => Option.fromNullishOr(found[0])),
			)

		const findByPrinterJobId = (printerJobId: PrinterJobId) =>
			findWhere(eq(printJobTable.printerJobId, printerJobId)).pipe(
				Effect.map((found) => Option.fromNullishOr(found[0])),
			)

		const insert = (
			job: NewPrintJob,
			filaments: ReadonlyArray<NewPrintJobFilament>,
			outputs: ReadonlyArray<NewPrintJobOutput>,
		) =>
			wrapDbError(
				Effect.gen(function* () {
					const inserted = yield* db
						.insert(printJobTable)
						.values({
							...job,
							finishedAt: Option.getOrNull(job.finishedAt),
							minutes: Option.getOrNull(job.minutes),
							plate: Option.getOrNull(job.plate),
							designId: Option.getOrNull(job.designId),
							failureReason: Option.getOrNull(job.failureReason),
							notes: Option.getOrNull(job.notes),
							printerJobId: Option.getOrNull(job.printerJobId),
							reviewNote: Option.getOrNull(job.reviewNote),
						})
						.onConflictDoNothing({ target: printJobTable.printerJobId })
						.returning({ id: printJobTable.id })

					if (inserted.length === 0) return false

					// Drizzle rejects an insert with no rows.
					if (filaments.length > 0) {
						yield* db
							.insert(printJobFilamentTable)
							.values(filaments.map((filament) => ({ ...filament, printJobId: job.id })))
					}

					if (outputs.length > 0) {
						yield* db
							.insert(printJobOutputTable)
							.values(outputs.map((output) => ({ ...output, printJobId: job.id })))
					}

					return true
				}),
			)

		return PrintJobRepository.of({ findAll, findById, findByPrinterJobId, insert })
	}),
)
