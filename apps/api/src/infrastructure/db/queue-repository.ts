import { desc, eq, getColumns, inArray, or, type SQL, sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Layer, Option, Schema } from "effect"
import { PlateId } from "../../domain/models/plate-id"
import { PrintPurpose } from "../../domain/models/print-job"
import { PrintJobId } from "../../domain/models/print-job-id"
import { type QueueEntryId, QueueEntryRecord } from "../../domain/models/queue-entry"
import {
	type NewQueueEntry,
	type QueueEntryPatch,
	QueueRepository,
} from "../../domain/repositories/queue-repository"
import { rowReaders, wrapDbError } from "./query"
import { designTable, plateTable, printJobTable, queueEntryTable } from "./schema"

const entries = rowReaders(QueueEntryRecord)
const runs = rowReaders(
	Schema.Struct({
		createdAt: Schema.Date,
		finishedBy: Schema.OptionFromNullOr(Schema.Struct({ id: PrintJobId, createdAt: Schema.Date })),
	}),
)

const purposes = rowReaders(Schema.Struct({ plateId: PlateId, purpose: PrintPurpose }))

export const QueueRepositoryLive = Layer.effect(
	QueueRepository,
	Effect.gen(function* () {
		const db = yield* makeWithDefaults()

		// An advisory lock covers a queue with no rows yet, which row locks cannot.
		const lock = () =>
			wrapDbError(
				db.execute(sql`select pg_advisory_xact_lock(hashtext('print_queue'))`).pipe(Effect.asVoid),
			)

		const findWhere = (condition: SQL | undefined) =>
			entries.many(
				db
					.select({
						...getColumns(queueEntryTable),
						plateName: plateTable.name,
						designSlug: designTable.slug,
						nozzleDiameterMm: plateTable.nozzleDiameterMm,
						bedType: plateTable.bedType,
					})
					.from(queueEntryTable)
					.leftJoin(plateTable, eq(queueEntryTable.plateId, plateTable.id))
					.leftJoin(designTable, eq(plateTable.designId, designTable.id))
					.where(condition),
			)

		const findActive = () => findWhere(inArray(queueEntryTable.status, ["queued", "printing"]))

		const findById = (id: QueueEntryId) =>
			findWhere(eq(queueEntryTable.id, id)).pipe(
				Effect.map((found) => Option.fromNullishOr(found[0])),
			)

		const findRuns: QueueRepository["Service"]["findRuns"] = ({ printJobId, plateId }) =>
			runs.many(
				db
					.select({
						createdAt: queueEntryTable.createdAt,
						finishedBy: { id: printJobTable.id, createdAt: printJobTable.createdAt },
					})
					.from(queueEntryTable)
					.leftJoin(printJobTable, eq(queueEntryTable.printJobId, printJobTable.id))
					.where(
						or(
							eq(queueEntryTable.printJobId, printJobId),
							Option.getOrUndefined(Option.map(plateId, (id) => eq(queueEntryTable.plateId, id))),
						),
					),
			)

		const findLastPurposes = (plateIds: ReadonlyArray<PlateId>) =>
			plateIds.length === 0
				? Effect.succeed(new Map<PlateId, PrintPurpose>())
				: purposes
						.many(
							db
								.selectDistinctOn([queueEntryTable.plateId], {
									plateId: queueEntryTable.plateId,
									purpose: queueEntryTable.purpose,
								})
								.from(queueEntryTable)
								.where(inArray(queueEntryTable.plateId, plateIds))
								.orderBy(queueEntryTable.plateId, desc(queueEntryTable.createdAt)),
						)
						.pipe(Effect.map((rows) => new Map(rows.map((row) => [row.plateId, row.purpose]))))

		const insert = (added: ReadonlyArray<NewQueueEntry>) =>
			Effect.gen(function* () {
				// Drizzle rejects an insert with no rows.
				if (added.length === 0) return

				yield* wrapDbError(
					db.insert(queueEntryTable).values(
						added.map((entry) => ({
							...entry,
							label: null,
							minutes: Option.getOrNull(entry.minutes),
							orderId: Option.getOrNull(entry.orderId),
							dueOn: Option.getOrNull(entry.dueOn),
							notes: Option.getOrNull(entry.notes),
							pinnedVersionId: Option.getOrNull(entry.pinnedVersionId),
						})),
					),
				)
			})

		// Drizzle leaves a column untouched when its value is undefined.
		const update = (id: QueueEntryId, patch: QueueEntryPatch) =>
			wrapDbError(
				db
					.update(queueEntryTable)
					.set({
						priority: patch.priority,
						status: patch.status,
						dueOn: patch.dueOn && Option.getOrNull(patch.dueOn),
						printJobId: patch.printJobId && Option.getOrNull(patch.printJobId),
						notes: patch.notes && Option.getOrNull(patch.notes),
						printAnyway: patch.printAnyway,
						pinnedPlace: patch.pinnedPlace && Option.getOrNull(patch.pinnedPlace),
						pinnedStartAt: patch.pinnedStartAt && Option.getOrNull(patch.pinnedStartAt),
						pinnedVersionId: patch.pinnedVersionId && Option.getOrNull(patch.pinnedVersionId),
						plateWashed: patch.plateWashed,
						rightPlateOn: patch.rightPlateOn,
						levelingOn: patch.levelingOn,
						firstLayerWatched: patch.firstLayerWatched,
						updatedAt: sql`now()`,
					})
					.where(eq(queueEntryTable.id, id))
					.pipe(Effect.asVoid),
			)

		return QueueRepository.of({
			lock,
			findActive,
			findById,
			findRuns,
			findLastPurposes,
			insert,
			update,
		})
	}),
)
