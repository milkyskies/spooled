import { describe, expect, layer } from "@effect/vitest"
import { sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Option } from "effect"
import { addPrintPhoto } from "../../application/use-case/add-print-photo"
import { getPrintPhoto } from "../../application/use-case/get-print-photo"
import { listPrintPhotoCounts } from "../../application/use-case/list-print-photo-counts"
import { listPrintPhotos } from "../../application/use-case/list-print-photos"
import { RecordPrintJobInput, recordPrintJob } from "../../application/use-case/record-print-job"
import { removePrintPhoto } from "../../application/use-case/remove-print-photo"
import { maxPictureBytes } from "../../domain/models/design-picture"
import { PrintJobId } from "../../domain/models/print-job-id"
import { maxPrintPhotos } from "../../domain/models/print-photo"
import { decoded, emptyDatabase, TestLive, testDatabaseUrl } from "./test-database"

const recordJob = decoded(RecordPrintJobInput, recordPrintJob)

const aPrint = (startedAt: string) =>
	recordJob({
		startedAt,
		finishedAt: null,
		minutes: null,
		outcome: "failed",
		purpose: "test",
		source: "manual",
		failureReason: "The corner lifted.",
		filaments: [],
	})

const twoPrints = Effect.gen(function* () {
	yield* emptyDatabase

	const db = yield* makeWithDefaults()

	yield* db.execute(sql`truncate print_job cascade`)

	const first = yield* aPrint("2026-12-01T10:00:00Z")
	const second = yield* aPrint("2026-12-01T12:00:00Z")

	return { first, second }
})

const jpeg = (marker: number) => new Uint8Array([0xff, 0xd8, 0xff, 0xe0, marker])

describe.skipIf(Option.isNone(testDatabaseUrl))("photos of a print, against Postgres", () => {
	layer(TestLive, { excludeTestServices: true, concurrent: false })((it) => {
		it.effect("keeps each photo with its print, oldest first, and gives the same bytes back", () =>
			Effect.gen(function* () {
				const { first, second } = yield* twoPrints
				const older = yield* addPrintPhoto({ id: first.id, bytes: jpeg(1) })
				const newer = yield* addPrintPhoto({ id: first.id, bytes: jpeg(2) })

				const listed = yield* listPrintPhotos({ id: first.id })
				const bytes = yield* getPrintPhoto({ id: first.id, photoId: newer.id })
				const other = yield* listPrintPhotos({ id: second.id })
				const counts = yield* listPrintPhotoCounts()

				expect(listed.map((photo) => photo.id)).toEqual([older.id, newer.id])
				expect(older).toMatchObject({ contentType: "image/jpeg", byteCount: 5 })
				expect(older.createdAt).toBeInstanceOf(Date)
				expect(Array.from(bytes.bytes)).toEqual(Array.from(jpeg(2)))
				expect(other).toEqual([])
				expect(counts).toEqual([{ printJobId: first.id, count: 2 }])
			}),
		)

		it.effect(
			"refuses a file that is not a picture, whatever its name says, and keeps nothing",
			() =>
				Effect.gen(function* () {
					const { first } = yield* twoPrints
					const text = new TextEncoder().encode("not a picture.jpg")

					const refused = yield* addPrintPhoto({ id: first.id, bytes: text }).pipe(Effect.flip)

					expect(refused._tag).toBe("UnsupportedPicture")
					expect(yield* listPrintPhotos({ id: first.id })).toEqual([])
				}),
		)

		it.effect("refuses a photo over the size limit and keeps nothing", () =>
			Effect.gen(function* () {
				const { first } = yield* twoPrints
				const big = new Uint8Array(maxPictureBytes + 1)
				big.set([0xff, 0xd8, 0xff])

				const refused = yield* addPrintPhoto({ id: first.id, bytes: big }).pipe(Effect.flip)

				expect(refused._tag).toBe("PictureTooLarge")
				expect(yield* listPrintPhotos({ id: first.id })).toEqual([])
			}),
		)

		it.effect("refuses an unknown print", () =>
			Effect.gen(function* () {
				yield* twoPrints

				const refused = yield* addPrintPhoto({
					id: PrintJobId.make("01930000-0000-7000-8000-000000000000"),
					bytes: jpeg(1),
				}).pipe(Effect.flip)

				expect(refused._tag).toBe("PrintJobNotFound")
			}),
		)

		it.effect("holds the limit when many phones add at once", () =>
			Effect.gen(function* () {
				const { first } = yield* twoPrints

				const results = yield* Effect.all(
					Array.from({ length: maxPrintPhotos + 4 }, (_, index) =>
						addPrintPhoto({ id: first.id, bytes: jpeg(index) }).pipe(Effect.result),
					),
					{ concurrency: "unbounded" },
				)

				const refusals = results.filter((result) => result._tag === "Failure")

				expect(yield* listPrintPhotos({ id: first.id })).toHaveLength(maxPrintPhotos)
				expect(refusals).toHaveLength(4)
				expect(refusals.every((result) => result.failure._tag === "TooManyPrintPhotos")).toBe(true)
			}),
		)

		it.effect("removes one photo and then says it is gone", () =>
			Effect.gen(function* () {
				const { first, second } = yield* twoPrints
				const kept = yield* addPrintPhoto({ id: first.id, bytes: jpeg(1) })
				const removed = yield* addPrintPhoto({ id: first.id, bytes: jpeg(2) })

				const wrongPrint = yield* removePrintPhoto({ id: second.id, photoId: removed.id }).pipe(
					Effect.flip,
				)

				yield* removePrintPhoto({ id: first.id, photoId: removed.id })

				const again = yield* getPrintPhoto({ id: first.id, photoId: removed.id }).pipe(Effect.flip)

				expect(wrongPrint._tag).toBe("PrintPhotoNotFound")
				expect(again._tag).toBe("PrintPhotoNotFound")
				expect((yield* listPrintPhotos({ id: first.id })).map((photo) => photo.id)).toEqual([
					kept.id,
				])
			}),
		)
	})
})
