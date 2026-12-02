import { asc, desc, eq, inArray, sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Layer, Option, Schema, Struct } from "effect"
import type { PlateId } from "../../domain/models/plate-id"
import {
	Measurement,
	PlateVersion,
	PlateVersionId,
	PlateVersionPicture,
} from "../../domain/models/plate-version"
import { PrintJobId } from "../../domain/models/print-job-id"
import {
	type NewPlateVersion,
	type PlateVersionPatch,
	PlateVersionRepository,
} from "../../domain/repositories/plate-version-repository"
import { rowReaders, wrapDbError } from "./query"
import { plateVersionPictureTable, plateVersionPrintTable, plateVersionTable } from "./schema"

const versionFields = Struct.omit(PlateVersion.fields, ["printJobIds", "hasPicture"])

const VersionRow = Schema.Struct(versionFields)
type VersionRow = typeof VersionRow.Type

const versions = rowReaders(VersionRow)
const pictures = rowReaders(PlateVersionPicture)
const linkRows = rowReaders(
	Schema.Struct({ printJobId: PrintJobId, plateVersionId: PlateVersionId }),
)
const pictureRows = rowReaders(Schema.Struct({ id: PlateVersionId }))

const encodeMeasurements = Schema.encodeSync(Schema.Array(Measurement))

export const PlateVersionRepositoryLive = Layer.effect(
	PlateVersionRepository,
	Effect.gen(function* () {
		const db = yield* makeWithDefaults()

		// The prints and the pictures live in tables of their own, so they are read for the whole list at once.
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

				return rows.map(
					(row) =>
						new PlateVersion({
							...row,
							printJobIds: links
								.filter((link) => link.plateVersionId === row.id)
								.map((link) => link.printJobId),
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

		const findById = (id: PlateVersionId) =>
			versions.first(db.select().from(plateVersionTable).where(eq(plateVersionTable.id, id))).pipe(
				Effect.flatMap(
					Option.match({
						onNone: () => Effect.succeedNone,
						onSome: (row) =>
							withRelations([row]).pipe(Effect.map((found) => Option.fromNullishOr(found[0]))),
					}),
				),
			)

		const insert = (version: NewPlateVersion) =>
			wrapDbError(
				db
					.insert(plateVersionTable)
					.values({
						...version,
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
			findById,
			insert,
			update,
			linkPrint,
			findPicture,
			putPicture,
			removePicture,
		})
	}),
)
