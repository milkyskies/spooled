import { and, asc, count as countRows, eq, sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Layer, Option } from "effect"
import type { PrintJobId } from "../../domain/models/print-job-id"
import {
	PrintPhoto,
	PrintPhotoBytes,
	PrintPhotoCount,
	type PrintPhotoId,
} from "../../domain/models/print-photo"
import { PrintPhotoRepository } from "../../domain/repositories/print-photo-repository"
import { rowReaders, wrapDbError } from "./query"
import { printPhotoTable } from "./schema"

const photos = rowReaders(PrintPhoto)
const photoBytes = rowReaders(PrintPhotoBytes)
const photoCounts = rowReaders(PrintPhotoCount)

const listed = {
	id: printPhotoTable.id,
	contentType: printPhotoTable.contentType,
	byteCount: printPhotoTable.byteCount,
	createdAt: printPhotoTable.createdAt,
}

export const PrintPhotoRepositoryLive = Layer.effect(
	PrintPhotoRepository,
	Effect.gen(function* () {
		const db = yield* makeWithDefaults()

		const list = (printJobId: PrintJobId) =>
			photos.many(
				db
					.select(listed)
					.from(printPhotoTable)
					.where(eq(printPhotoTable.printJobId, printJobId))
					.orderBy(asc(printPhotoTable.createdAt), asc(printPhotoTable.id)),
			)

		const find = (printJobId: PrintJobId, photoId: PrintPhotoId) =>
			photoBytes.first(
				db
					.select({
						id: printPhotoTable.id,
						printJobId: printPhotoTable.printJobId,
						contentType: printPhotoTable.contentType,
						bytes: printPhotoTable.bytes,
					})
					.from(printPhotoTable)
					.where(and(eq(printPhotoTable.printJobId, printJobId), eq(printPhotoTable.id, photoId))),
			)

		const lock = (printJobId: PrintJobId) =>
			wrapDbError(
				db
					.execute(sql`select pg_advisory_xact_lock(hashtext(${`print_photo:${printJobId}`}))`)
					.pipe(Effect.asVoid),
			)

		const count = (printJobId: PrintJobId) =>
			wrapDbError(
				db
					.select({ photos: countRows() })
					.from(printPhotoTable)
					.where(eq(printPhotoTable.printJobId, printJobId)),
			).pipe(Effect.map((rows) => rows[0]?.photos ?? 0))

		const add = (photo: PrintPhotoBytes) =>
			photos
				.first(
					db
						.insert(printPhotoTable)
						.values({
							id: photo.id,
							printJobId: photo.printJobId,
							contentType: photo.contentType,
							bytes: Buffer.from(photo.bytes),
							byteCount: photo.bytes.length,
						})
						.returning(listed),
				)
				.pipe(
					Effect.flatMap(
						Option.match({
							onNone: () => Effect.die("The photo was inserted and not returned."),
							onSome: Effect.succeed,
						}),
					),
				)

		const remove = (printJobId: PrintJobId, photoId: PrintPhotoId) =>
			wrapDbError(
				db
					.delete(printPhotoTable)
					.where(and(eq(printPhotoTable.printJobId, printJobId), eq(printPhotoTable.id, photoId)))
					.returning({ id: printPhotoTable.id }),
			).pipe(Effect.map((removed) => removed.length > 0))

		const counts = () =>
			photoCounts.many(
				db
					.select({ printJobId: printPhotoTable.printJobId, count: countRows() })
					.from(printPhotoTable)
					.groupBy(printPhotoTable.printJobId),
			)

		return PrintPhotoRepository.of({ list, find, lock, count, add, remove, counts })
	}),
)
