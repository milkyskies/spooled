import { createHash } from "node:crypto"
import { and, asc, eq, inArray, notExists, sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Layer, Option, Schema } from "effect"
import type { ListingId } from "../../domain/models/listing"
import {
	ListingFileBytes,
	ListingFileId,
	type ListingImageId,
	ListingImageRecord,
} from "../../domain/models/listing-image"
import type { ProductId } from "../../domain/models/product"
import { DbError } from "../../domain/repositories/db-error"
import {
	type ListingImagePatch,
	ListingImageRepository,
	type NewListingImage,
} from "../../domain/repositories/listing-image-repository"
import { rowReaders, wrapDbError } from "./query"
import { listingFileTable, listingImageTable } from "./schema"

const images = rowReaders(ListingImageRecord)
const files = rowReaders(ListingFileBytes)
const fileIds = rowReaders(Schema.Struct({ id: ListingFileId }))

export const ListingImageRepositoryLive = Layer.effect(
	ListingImageRepository,
	Effect.gen(function* () {
		const db = yield* makeWithDefaults()

		const findByListings = (listingIds: ReadonlyArray<ListingId>) =>
			images.many(
				db
					.select({
						id: listingImageTable.id,
						listingId: listingImageTable.listingId,
						job: listingImageTable.job,
						kind: listingImageTable.kind,
						note: listingImageTable.note,
						createdAt: listingImageTable.createdAt,
						updatedAt: listingImageTable.updatedAt,
						file: {
							id: listingFileTable.id,
							contentType: listingFileTable.contentType,
							byteCount: listingFileTable.byteCount,
						},
					})
					.from(listingImageTable)
					.leftJoin(listingFileTable, eq(listingImageTable.fileId, listingFileTable.id))
					.where(inArray(listingImageTable.listingId, [...listingIds]))
					.orderBy(
						asc(listingImageTable.listingId),
						asc(listingImageTable.position),
						asc(listingImageTable.id),
					),
			)

		const findFileIds = (productId: ProductId) =>
			fileIds
				.many(
					db
						.select({ id: listingFileTable.id })
						.from(listingFileTable)
						.where(eq(listingFileTable.productId, productId)),
				)
				.pipe(Effect.map((found) => found.map((file) => file.id)))

		const findFile = (fileId: ListingFileId) =>
			files.first(db.select().from(listingFileTable).where(eq(listingFileTable.id, fileId)))

		const storeFile = (file: ListingFileBytes) =>
			Effect.gen(function* () {
				const sha256 = createHash("sha256").update(file.bytes).digest("hex")
				const stored = and(
					eq(listingFileTable.productId, file.productId),
					eq(listingFileTable.sha256, sha256),
				)

				yield* wrapDbError(
					db
						.insert(listingFileTable)
						.values({
							...file,
							bytes: Buffer.from(file.bytes),
							byteCount: file.bytes.length,
							sha256,
						})
						.onConflictDoNothing({
							target: [listingFileTable.productId, listingFileTable.sha256],
						}),
				)

				const found = yield* fileIds.first(
					db.select({ id: listingFileTable.id }).from(listingFileTable).where(stored),
				)

				return yield* Option.match(found, {
					onNone: () =>
						Effect.fail(new DbError({ cause: "the stored file could not be read back" })),
					onSome: ({ id }) => Effect.succeed(id),
				})
			})

		const removeUnusedFiles = (productId: ProductId) =>
			wrapDbError(
				db
					.delete(listingFileTable)
					.where(
						and(
							eq(listingFileTable.productId, productId),
							notExists(
								db
									.select({ id: listingImageTable.id })
									.from(listingImageTable)
									.where(eq(listingImageTable.fileId, listingFileTable.id)),
							),
						),
					)
					.pipe(Effect.asVoid),
			)

		const append = (listingId: ListingId, added: ReadonlyArray<NewListingImage>) =>
			Effect.gen(function* () {
				if (added.length === 0) return

				const next = sql<number>`(
					select coalesce(max(${listingImageTable.position}) + 1, 0)
					from ${listingImageTable}
					where ${listingImageTable.listingId} = ${listingId}
				)`

				yield* wrapDbError(
					db.insert(listingImageTable).values(
						added.map((image, index) => ({
							id: image.id,
							listingId,
							job: image.job,
							kind: image.kind,
							note: Option.getOrNull(image.note),
							fileId: Option.getOrNull(image.fileId),
							position: sql`${next} + ${index}::integer`,
						})),
					),
				)
			})

		// Drizzle leaves a column untouched when its value is undefined.
		const update = (id: ListingImageId, patch: ListingImagePatch) =>
			wrapDbError(
				db
					.update(listingImageTable)
					.set({
						job: patch.job,
						kind: patch.kind,
						note: patch.note && Option.getOrNull(patch.note),
						fileId: patch.fileId && Option.getOrNull(patch.fileId),
						updatedAt: sql`now()`,
					})
					.where(eq(listingImageTable.id, id))
					.pipe(Effect.asVoid),
			)

		const setOrder = (ids: ReadonlyArray<ListingImageId>) =>
			Effect.gen(function* () {
				if (ids.length === 0) return

				const ordered = sql`array[${sql.join(
					ids.map((id) => sql`${id}`),
					sql`, `,
				)}]::uuid[]`

				yield* wrapDbError(
					db
						.update(listingImageTable)
						.set({ position: sql`array_position(${ordered}, ${listingImageTable.id}) - 1` })
						.where(sql`${listingImageTable.id} = any(${ordered})`),
				)
			})

		const remove = (id: ListingImageId) =>
			wrapDbError(
				db.delete(listingImageTable).where(eq(listingImageTable.id, id)).pipe(Effect.asVoid),
			)

		const removeAll = (listingId: ListingId) =>
			wrapDbError(
				db
					.delete(listingImageTable)
					.where(eq(listingImageTable.listingId, listingId))
					.pipe(Effect.asVoid),
			)

		return ListingImageRepository.of({
			findByListings,
			findFileIds,
			findFile,
			storeFile,
			removeUnusedFiles,
			append,
			update,
			setOrder,
			remove,
			removeAll,
		})
	}),
)
