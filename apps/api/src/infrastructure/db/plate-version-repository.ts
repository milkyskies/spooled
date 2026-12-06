import { and, asc, desc, eq, inArray, max, min, sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Array as Arr, Effect, Layer, Option, Order, Schema, Struct } from "effect"
import type { PlateId } from "../../domain/models/plate-id"
import {
	Measurement,
	PlateVersion,
	PlateVersionId,
	PlateVersionPicture,
	VersionSlice,
} from "../../domain/models/plate-version"
import { PrintJobId } from "../../domain/models/print-job-id"
import { SlicedFileId } from "../../domain/models/sliced-file"
import {
	type NewPlateVersion,
	type PlateVersionPatch,
	PlateVersionRepository,
} from "../../domain/repositories/plate-version-repository"
import { rowReaders, wrapDbError } from "./query"
import {
	plateSlicedFileTable,
	plateVersionPictureTable,
	plateVersionPrintTable,
	plateVersionTable,
	slicedFileTable,
} from "./schema"

const versionFields = Struct.omit(PlateVersion.fields, ["printJobIds", "slices", "hasPicture"])

const VersionRow = Schema.Struct(versionFields)
type VersionRow = typeof VersionRow.Type

const versions = rowReaders(VersionRow)
const pictures = rowReaders(PlateVersionPicture)
const linkRows = rowReaders(
	Schema.Struct({ printJobId: PrintJobId, plateVersionId: PlateVersionId }),
)
const pictureRows = rowReaders(Schema.Struct({ id: PlateVersionId }))
const SliceRow = Schema.Struct({
	versionId: PlateVersionId,
	fileId: SlicedFileId,
	fingerprint: Schema.String,
	firstAt: Schema.Date,
	slicedAt: Schema.Date,
})
type SliceRow = typeof SliceRow.Type

const sliceRows = rowReaders(SliceRow)

const byFirstGiven = Order.mapInput(Order.Date, (row: SliceRow) => row.firstAt)
const byLastGiven = Order.flip(Order.mapInput(Order.Date, (slice: VersionSlice) => slice.slicedAt))

// The first file a version was given came with its model. Every later one changed only the settings.
const versionSlices = (rows: ReadonlyArray<SliceRow>) =>
	Arr.sort(
		Arr.sort(rows, byFirstGiven).map(
			(row, index) =>
				new VersionSlice({
					fileId: row.fileId,
					fingerprint: row.fingerprint,
					slicedAt: row.slicedAt,
					settingsOnly: index > 0,
				}),
		),
		byLastGiven,
	)

const encodeMeasurements = Schema.encodeSync(Schema.Array(Measurement))

export const PlateVersionRepositoryLive = Layer.effect(
	PlateVersionRepository,
	Effect.gen(function* () {
		const db = yield* makeWithDefaults()

		// The prints, the slices and the pictures live in tables of their own, so they are read for the whole list at once.
		const withRelations = (rows: ReadonlyArray<VersionRow>) =>
			Effect.gen(function* () {
				if (rows.length === 0) return []

				const ids = rows.map((row) => row.id)
				const links = yield* linkRows.many(
					db
						.select({
							printJobId: plateVersionPrintTable.printJobId,
							plateVersionId: plateVersionPrintTable.plateVersionId,
						})
						.from(plateVersionPrintTable)
						.where(inArray(plateVersionPrintTable.plateVersionId, ids))
						.orderBy(asc(plateVersionPrintTable.createdAt)),
				)
				const withPicture = yield* pictureRows.many(
					db
						.select({ id: plateVersionPictureTable.plateVersionId })
						.from(plateVersionPictureTable)
						.where(inArray(plateVersionPictureTable.plateVersionId, ids)),
				)
				const pictured = new Set(withPicture.map((row) => row.id))
				const slices = yield* sliceRows.many(
					db
						.select({
							versionId: plateSlicedFileTable.plateVersionId,
							fileId: slicedFileTable.id,
							fingerprint: slicedFileTable.fingerprint,
							firstAt: min(plateSlicedFileTable.storedAt),
							slicedAt: max(plateSlicedFileTable.storedAt),
						})
						.from(plateSlicedFileTable)
						.innerJoin(slicedFileTable, eq(plateSlicedFileTable.slicedFileId, slicedFileTable.id))
						.where(inArray(plateSlicedFileTable.plateVersionId, ids))
						.groupBy(plateSlicedFileTable.plateVersionId, slicedFileTable.id),
				)

				return rows.map(
					(row) =>
						new PlateVersion({
							...row,
							printJobIds: links
								.filter((link) => link.plateVersionId === row.id)
								.map((link) => link.printJobId),
							slices: versionSlices(slices.filter((slice) => slice.versionId === row.id)),
							hasPicture: pictured.has(row.id),
						}),
				)
			})

		const findByPlate = (plateId: PlateId) =>
			versions
				.many(
					db
						.select()
						.from(plateVersionTable)
						.where(eq(plateVersionTable.plateId, plateId))
						.orderBy(desc(plateVersionTable.number)),
				)
				.pipe(Effect.flatMap(withRelations))

		const findByPlates = (plateIds: ReadonlyArray<PlateId>) =>
			plateIds.length === 0
				? Effect.succeed([])
				: versions
						.many(
							db
								.select()
								.from(plateVersionTable)
								.where(inArray(plateVersionTable.plateId, plateIds))
								.orderBy(asc(plateVersionTable.plateId), desc(plateVersionTable.number)),
						)
						.pipe(Effect.flatMap(withRelations))

		const withRelationsOf = (row: Option.Option<VersionRow>) =>
			Option.match(row, {
				onNone: () => Effect.succeedNone,
				onSome: (found) =>
					withRelations([found]).pipe(Effect.map((read) => Option.fromNullishOr(read[0]))),
			})

		const findById = (id: PlateVersionId) =>
			versions
				.first(db.select().from(plateVersionTable).where(eq(plateVersionTable.id, id)))
				.pipe(Effect.flatMap(withRelationsOf))

		const findByModelHash = (modelHash: string) =>
			versions
				.first(
					db
						.select()
						.from(plateVersionTable)
						.where(eq(plateVersionTable.modelHash, modelHash))
						.orderBy(desc(plateVersionTable.createdAt))
						.limit(1),
				)
				.pipe(Effect.flatMap(withRelationsOf))

		const fillModelHashes = () => {
			const newestModel = sql`(
				SELECT ${slicedFileTable.modelHash} FROM ${plateSlicedFileTable}
				INNER JOIN ${slicedFileTable} ON ${slicedFileTable.id} = ${plateSlicedFileTable.slicedFileId}
				WHERE ${plateSlicedFileTable.plateVersionId} = ${plateVersionTable.id} AND ${slicedFileTable.modelHash} IS NOT NULL
				ORDER BY ${plateSlicedFileTable.storedAt} DESC
				LIMIT 1
			)`

			return wrapDbError(
				db
					.update(plateVersionTable)
					.set({ modelHash: newestModel, updatedAt: sql`now()` })
					.where(
						and(
							sql`${newestModel} IS NOT NULL`,
							sql`${plateVersionTable.modelHash} IS DISTINCT FROM ${newestModel}`,
						),
					)
					.returning({ id: plateVersionTable.id }),
			).pipe(Effect.map((changed) => changed.length))
		}

		const insert = (version: NewPlateVersion) =>
			wrapDbError(
				db
					.insert(plateVersionTable)
					.values({
						...version,
						modelHash: Option.getOrNull(version.modelHash),
						commit: Option.getOrNull(version.commit),
						changed: Option.getOrNull(version.changed),
					})
					.pipe(Effect.asVoid),
			)

		// Drizzle leaves a column untouched when its value is undefined.
		const update = (id: PlateVersionId, patch: PlateVersionPatch) =>
			wrapDbError(
				db
					.update(plateVersionTable)
					.set({
						modelHash: patch.modelHash && Option.getOrNull(patch.modelHash),
						commit: patch.commit && Option.getOrNull(patch.commit),
						uncommitted: patch.uncommitted,
						changed: patch.changed && Option.getOrNull(patch.changed),
						verdict: patch.verdict,
						verdictReason: patch.verdictReason && Option.getOrNull(patch.verdictReason),
						measurements: patch.measurements && encodeMeasurements(patch.measurements),
						updatedAt: sql`now()`,
					})
					.where(eq(plateVersionTable.id, id))
					.pipe(Effect.asVoid),
			)

		const linkPrint = (printJobId: PrintJobId, versionId: PlateVersionId) =>
			wrapDbError(
				db
					.insert(plateVersionPrintTable)
					.values({ printJobId, plateVersionId: versionId })
					.onConflictDoUpdate({
						target: plateVersionPrintTable.printJobId,
						set: { plateVersionId: versionId, updatedAt: sql`now()` },
					})
					.pipe(Effect.asVoid),
			)

		const findPicture = (id: PlateVersionId) =>
			pictures.first(
				db
					.select({
						versionId: plateVersionPictureTable.plateVersionId,
						contentType: plateVersionPictureTable.contentType,
						bytes: plateVersionPictureTable.bytes,
					})
					.from(plateVersionPictureTable)
					.where(eq(plateVersionPictureTable.plateVersionId, id)),
			)

		const putPicture = (picture: PlateVersionPicture) => {
			const stored = { contentType: picture.contentType, bytes: Buffer.from(picture.bytes) }

			return wrapDbError(
				db
					.insert(plateVersionPictureTable)
					.values({ ...stored, plateVersionId: picture.versionId })
					.onConflictDoUpdate({
						target: plateVersionPictureTable.plateVersionId,
						set: { ...stored, updatedAt: sql`now()` },
					}),
			).pipe(Effect.asVoid)
		}

		const removePicture = (id: PlateVersionId) =>
			wrapDbError(
				db
					.delete(plateVersionPictureTable)
					.where(eq(plateVersionPictureTable.plateVersionId, id))
					.returning({ id: plateVersionPictureTable.plateVersionId }),
			).pipe(Effect.map((removed) => removed.length > 0))

		return PlateVersionRepository.of({
			findByPlate,
			findByPlates,
			findById,
			findByModelHash,
			fillModelHashes,
			insert,
			update,
			linkPrint,
			findPicture,
			putPicture,
			removePicture,
		})
	}),
)
