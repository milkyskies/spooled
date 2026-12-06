import {
	and,
	asc,
	count,
	desc,
	eq,
	getColumns,
	gte,
	inArray,
	isNotNull,
	lt,
	ne,
	type SQL,
	sql,
} from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { alias } from "drizzle-orm/pg-core"
import { Effect, Layer, Option, Schema, Struct } from "effect"
import { PlateId } from "../../domain/models/plate-id"
import {
	OutsideStart,
	type PrinterJobId,
	PrintJob,
	PrintJobFilament,
	PrintJobOutput,
	PrintJobRecord,
} from "../../domain/models/print-job"
import { PrintJobId } from "../../domain/models/print-job-id"
import { BedKey, NozzleKey, Slug } from "../../domain/models/values"
import {
	type ChargedPrintJobFilament,
	type NewPrintJob,
	type NewPrintJobFilament,
	type NewPrintJobOutput,
	type PrintJobFilter,
	type PrintJobPatch,
	PrintJobRepository,
} from "../../domain/repositories/print-job-repository"
import { rowReaders, wrapDbError } from "./query"
import {
	bedTable,
	designTable,
	filamentTable,
	nozzleTable,
	plateOutputTable,
	plateSlicedFileTable,
	plateTable,
	plateVersionPrintTable,
	printJobFilamentTable,
	printJobOutputTable,
	printJobSpoolChargeTable,
	printJobTable,
	productTable,
	spoolTable,
} from "./schema"

const jobs = rowReaders(
	Schema.Struct({
		...PrintJob.fields,
		designSlug: Schema.OptionFromNullOr(Slug),
		leftNozzleKey: Schema.OptionFromNullOr(NozzleKey),
		rightNozzleKey: Schema.OptionFromNullOr(NozzleKey),
		bedKey: Schema.OptionFromNullOr(BedKey),
		outsideStart: Schema.OptionFromNullOr(OutsideStart),
	}),
)
const jobFilaments = rowReaders(
	Schema.Struct({ printJobId: PrintJobId, ...PrintJobFilament.fields }),
)
const jobOutputs = rowReaders(Schema.Struct({ printJobId: PrintJobId, ...PrintJobOutput.fields }))
const plateOutputs = rowReaders(Schema.Struct({ plateId: PlateId, ...PrintJobOutput.fields }))
const plateRuns = rowReaders(Schema.Struct({ plateId: PlateId, runs: Schema.Int }))

// Both joins read the same table, so each needs a name of its own.
const leftNozzle = alias(nozzleTable, "left_nozzle")
const rightNozzle = alias(nozzleTable, "right_nozzle")

export const PrintJobRepositoryLive = Layer.effect(
	PrintJobRepository,
	Effect.gen(function* () {
		const db = yield* makeWithDefaults()

		const insertFilaments = (
			printJobId: PrintJobId,
			filaments: ReadonlyArray<NewPrintJobFilament>,
		) =>
			Effect.gen(function* () {
				// Drizzle rejects an insert with no rows.
				if (filaments.length === 0) return

				yield* db
					.insert(printJobFilamentTable)
					.values(filaments.map(({ spoolId, grams }) => ({ spoolId, grams, printJobId })))
			})

		const insertCharges = (
			printJobId: PrintJobId,
			filaments: ReadonlyArray<ChargedPrintJobFilament>,
		) =>
			Effect.gen(function* () {
				if (filaments.length === 0) return

				yield* db.insert(printJobSpoolChargeTable).values(
					filaments.map(({ spoolId, takenGrams, ceilingGrams }) => ({
						spoolId,
						takenGrams,
						ceilingGrams,
						printJobId,
					})),
				)
			})

		const insertOutputs = (printJobId: PrintJobId, outputs: ReadonlyArray<NewPrintJobOutput>) =>
			Effect.gen(function* () {
				if (outputs.length === 0) return

				yield* db
					.insert(printJobOutputTable)
					.values(outputs.map(({ productId, quantity }) => ({ productId, quantity, printJobId })))
			})

		const findWhere = (condition: SQL | undefined) =>
			Effect.gen(function* () {
				const found = yield* jobs.many(
					db
						.select({
							...getColumns(printJobTable),
							designSlug: designTable.slug,
							leftNozzleKey: leftNozzle.key,
							rightNozzleKey: rightNozzle.key,
							bedKey: bedTable.key,
							outsideStart: sql<OutsideStart | null>`case
								when not ${printJobTable.startedOutside} then null
								when exists (select 1 from ${plateVersionPrintTable} where ${plateVersionPrintTable.printJobId} = ${printJobTable.id}) then 'from-version'
								when ${printJobTable.slicedFileId} is not null then 'not-from-plate'
								else 'no-file'
							end`,
						})
						.from(printJobTable)
						.leftJoin(designTable, eq(printJobTable.designId, designTable.id))
						.leftJoin(leftNozzle, eq(printJobTable.leftNozzleId, leftNozzle.id))
						.leftJoin(rightNozzle, eq(printJobTable.rightNozzleId, rightNozzle.id))
						.leftJoin(bedTable, eq(printJobTable.bedId, bedTable.id))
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
				const listed = yield* plateOutputs.many(
					db
						.select({
							plateId: plateOutputTable.plateId,
							productId: plateOutputTable.productId,
							productSku: productTable.sku,
							quantity: plateOutputTable.quantity,
						})
						.from(plateOutputTable)
						.innerJoin(productTable, eq(plateOutputTable.productId, productTable.id))
						.where(
							inArray(
								plateOutputTable.plateId,
								found.flatMap((job) => Option.toArray(job.plateId)),
							),
						)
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
							plateOutputs: listed
								.filter((output) => Option.contains(job.plateId, output.plateId))
								.map(Struct.omit(["plateId"])),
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
					filter.plateRuns &&
						and(
							inArray(printJobTable.plateId, filter.plateRuns.plateIds),
							gte(printJobTable.createdAt, filter.plateRuns.recordedFrom),
						),
				),
			)

		const findById = (id: PrintJobId) =>
			findWhere(eq(printJobTable.id, id)).pipe(
				Effect.map((found) => Option.fromNullishOr(found[0])),
			)

		// The lock is taken on its own, because Postgres refuses it on the outer join that reads the job.
		const findForUpdate = (id: PrintJobId) =>
			wrapDbError(
				db
					.select({ id: printJobTable.id })
					.from(printJobTable)
					.where(eq(printJobTable.id, id))
					.for("update"),
			).pipe(Effect.andThen(findById(id)))

		// Drizzle leaves a column untouched when its value is undefined.
		const update = (id: PrintJobId, patch: PrintJobPatch) =>
			wrapDbError(
				Effect.gen(function* () {
					yield* db
						.update(printJobTable)
						.set({
							startedAt: patch.startedAt,
							finishedAt: patch.finishedAt && Option.getOrNull(patch.finishedAt),
							minutes: patch.minutes && Option.getOrNull(patch.minutes),
							outcome: patch.outcome,
							purpose: patch.purpose,
							failureReason: patch.failureReason && Option.getOrNull(patch.failureReason),
							notes: patch.notes && Option.getOrNull(patch.notes),
							needsReview: patch.needsReview,
							gramsEstimate: patch.gramsEstimate && Option.getOrNull(patch.gramsEstimate),
							plateId: patch.plateId && Option.getOrNull(patch.plateId),
							leftNozzleId: patch.leftNozzleId && Option.getOrNull(patch.leftNozzleId),
							rightNozzleId: patch.rightNozzleId && Option.getOrNull(patch.rightNozzleId),
							bedId: patch.bedId && Option.getOrNull(patch.bedId),
							// Strictly later even for two writes in the same millisecond, which is all a client can compare.
							updatedAt: sql`greatest(now(), ${printJobTable.updatedAt} + interval '1 millisecond')`,
						})
						.where(eq(printJobTable.id, id))

					if (patch.filaments !== undefined) {
						yield* db.delete(printJobFilamentTable).where(eq(printJobFilamentTable.printJobId, id))
						yield* insertFilaments(id, patch.filaments)
					}

					if (patch.outputs !== undefined) {
						yield* db.delete(printJobOutputTable).where(eq(printJobOutputTable.printJobId, id))
						yield* insertOutputs(id, patch.outputs)
					}
				}),
			)

		const findByPrinterJobId = (printerJobId: PrinterJobId) =>
			findWhere(eq(printJobTable.printerJobId, printerJobId)).pipe(
				Effect.map((found) => Option.fromNullishOr(found[0])),
			)

		// A print is linked to the latest slice its plate had been given when the print started.
		// A job given the file its run saved keeps it.
		const linkSlicedFile = (job: NewPrintJob) =>
			Option.match(Option.all({ plate: job.plate, designId: job.designId }), {
				onNone: () => Effect.void,
				onSome: ({ plate, designId }) =>
					Option.isSome(job.slicedFileId)
						? Effect.void
						: db
								.update(printJobTable)
								.set({
									slicedFileId: sql`(
								select ${plateSlicedFileTable.slicedFileId}
								from ${plateSlicedFileTable}
								inner join ${plateTable} on ${plateTable.id} = ${plateSlicedFileTable.plateId}
								where ${plateTable.designId} = ${designId} and ${plateTable.name} = ${plate}
									and ${plateSlicedFileTable.storedAt} <= ${job.startedAt}
								order by ${plateSlicedFileTable.storedAt} desc
								limit 1
							)`,
								})
								.where(eq(printJobTable.id, job.id)),
			})

		const insert = (
			job: NewPrintJob,
			filaments: ReadonlyArray<ChargedPrintJobFilament>,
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
							gramsEstimate: Option.getOrNull(job.gramsEstimate),
							plateId: Option.getOrNull(job.plateId),
							leftNozzleId: Option.getOrNull(job.leftNozzleId),
							rightNozzleId: Option.getOrNull(job.rightNozzleId),
							bedId: Option.getOrNull(job.bedId),
							slicedFileId: Option.getOrNull(job.slicedFileId),
						})
						.onConflictDoNothing({ target: printJobTable.printerJobId })
						.returning({ id: printJobTable.id })

					if (inserted.length === 0) return false

					yield* insertFilaments(job.id, filaments)
					yield* insertCharges(job.id, filaments)
					yield* insertOutputs(job.id, outputs)
					yield* linkSlicedFile(job)

					return true
				}),
			)

		const countPlateRuns = ({
			plateIds,
			recordedFrom,
			forStock,
		}: {
			readonly plateIds: ReadonlyArray<PlateId>
			readonly recordedFrom: Date
			readonly forStock: boolean
		}) =>
			plateRuns
				.many(
					db
						.select({ plateId: printJobTable.plateId, runs: count() })
						.from(printJobTable)
						.where(
							and(
								isNotNull(printJobTable.plateId),
								inArray(printJobTable.plateId, plateIds),
								eq(printJobTable.outcome, "success"),
								forStock ? eq(printJobTable.purpose, "stock") : ne(printJobTable.purpose, "stock"),
								gte(printJobTable.createdAt, recordedFrom),
							),
						)
						.groupBy(printJobTable.plateId),
				)
				.pipe(Effect.map((rows) => new Map(rows.map((row) => [row.plateId, row.runs]))))

		return PrintJobRepository.of({
			findAll,
			findById,
			findForUpdate,
			findByPrinterJobId,
			insert,
			update,
			countPlateRuns,
		})
	}),
)
