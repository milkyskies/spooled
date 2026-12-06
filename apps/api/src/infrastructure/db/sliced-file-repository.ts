import { and, desc, eq, isNull, lte, max } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Layer, Option, Schema } from "effect"
import type { PlateId } from "../../domain/models/plate-id"
import type { PrintJobId } from "../../domain/models/print-job-id"
import { SlicedFile, SlicedFileId, SlicedFileInfo } from "../../domain/models/sliced-file"
import {
	type NewSlicedFile,
	SlicedFileRepository,
} from "../../domain/repositories/sliced-file-repository"
import { rowReaders, wrapDbError } from "./query"
import { plateSlicedFileTable, printJobTable, slicedFileTable } from "./schema"

const infos = rowReaders(SlicedFileInfo)
const files = rowReaders(SlicedFile)
const fileIds = rowReaders(Schema.Struct({ id: SlicedFileId }))

const infoColumns = {
	id: slicedFileTable.id,
	filename: slicedFileTable.filename,
	sizeBytes: slicedFileTable.sizeBytes,
	fingerprint: slicedFileTable.fingerprint,
	storedAt: slicedFileTable.createdAt,
}

export const SlicedFileRepositoryLive = Layer.effect(
	SlicedFileRepository,
	Effect.gen(function* () {
		const db = yield* makeWithDefaults()

		const keep = (file: NewSlicedFile) =>
			Effect.gen(function* () {
				const inserted = yield* wrapDbError(
					db
						.insert(slicedFileTable)
						.values({
							id: file.id,
							fingerprint: file.fingerprint,
							modelHash: Option.getOrNull(file.modelHash),
							filename: file.filename,
							sizeBytes: file.bytes.length,
							bytes: Buffer.from(file.bytes),
						})
						.onConflictDoNothing({ target: slicedFileTable.fingerprint })
						.returning({ id: slicedFileTable.id }),
				)
				const stored = yield* infos.many(
					db
						.select(infoColumns)
						.from(slicedFileTable)
						.where(eq(slicedFileTable.fingerprint, file.fingerprint)),
				)
				const found = stored[0]

				if (found === undefined) {
					return yield* Effect.die("a sliced file just stored could not be read back")
				}

				return { file: found, alreadyStored: inserted.length === 0 }
			})

		const store: SlicedFileRepository["Service"]["store"] = (given, file, at) =>
			Effect.gen(function* () {
				const kept = yield* keep(file)

				yield* wrapDbError(
					db.insert(plateSlicedFileTable).values({
						plateId: given.plateId,
						plateVersionId: given.versionId,
						slicedFileId: kept.file.id,
						storedAt: at,
					}),
				)

				return kept
			})

		const storeLoose = (file: NewSlicedFile) =>
			keep(file).pipe(Effect.map(({ file: kept }) => kept))

		const findForPlate = (plateId: PlateId) =>
			infos.many(
				db
					.select(infoColumns)
					.from(plateSlicedFileTable)
					.innerJoin(slicedFileTable, eq(plateSlicedFileTable.slicedFileId, slicedFileTable.id))
					.where(eq(plateSlicedFileTable.plateId, plateId))
					.groupBy(slicedFileTable.id)
					.orderBy(desc(max(plateSlicedFileTable.storedAt))),
			)

		const findForPlateAt = (plateId: PlateId, at: Date) =>
			files.first(
				db
					.select({ ...infoColumns, bytes: slicedFileTable.bytes })
					.from(plateSlicedFileTable)
					.innerJoin(slicedFileTable, eq(plateSlicedFileTable.slicedFileId, slicedFileTable.id))
					.where(
						and(eq(plateSlicedFileTable.plateId, plateId), lte(plateSlicedFileTable.storedAt, at)),
					)
					.orderBy(desc(plateSlicedFileTable.storedAt))
					.limit(1),
			)

		const find = (id: SlicedFileId) =>
			files.first(
				db
					.select({ ...infoColumns, bytes: slicedFileTable.bytes })
					.from(slicedFileTable)
					.where(eq(slicedFileTable.id, id)),
			)

		const findWithoutModelHash = () =>
			fileIds
				.many(
					db
						.select({ id: slicedFileTable.id })
						.from(slicedFileTable)
						.where(isNull(slicedFileTable.modelHash)),
				)
				.pipe(Effect.map((rows) => rows.map((row) => row.id)))

		const setModelHash = (id: SlicedFileId, modelHash: string) =>
			wrapDbError(
				db
					.update(slicedFileTable)
					.set({ modelHash })
					.where(eq(slicedFileTable.id, id))
					.pipe(Effect.asVoid),
			)

		const linkJob = (jobId: PrintJobId, fileId: SlicedFileId) =>
			wrapDbError(
				db
					.update(printJobTable)
					.set({ slicedFileId: fileId })
					.where(eq(printJobTable.id, jobId))
					.pipe(Effect.asVoid),
			)

		const findForJob = (jobId: PrintJobId) =>
			infos.first(
				db
					.select(infoColumns)
					.from(printJobTable)
					.innerJoin(slicedFileTable, eq(printJobTable.slicedFileId, slicedFileTable.id))
					.where(eq(printJobTable.id, jobId)),
			)

		return SlicedFileRepository.of({
			store,
			storeLoose,
			findForPlate,
			findForPlateAt,
			find,
			findWithoutModelHash,
			setModelHash,
			linkJob,
			findForJob,
		})
	}),
)
