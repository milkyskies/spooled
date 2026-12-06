import { describe, expect, layer } from "@effect/vitest"
import { Effect, Option } from "effect"
import { SlicedFileId } from "../../domain/models/sliced-file"
import { Grams } from "../../domain/models/values"
import { RunFileRepository } from "../../domain/repositories/run-file-repository"
import { SlicedFileRepository } from "../../domain/repositories/sliced-file-repository"
import { emptyDatabase, TestLive, testDatabaseUrl } from "./test-database"

const firstSeenAt = new Date("2026-12-05T10:00:00.123Z")
const at = new Date("2026-12-05T10:00:15Z")

const looseFile = (id: string, filename: string) => ({
	id: SlicedFileId.make(id),
	fingerprint: "the-same-layers",
	modelHash: Option.none(),
	filename,
	bytes: new Uint8Array([1, 2, 3]),
})

describe.skipIf(Option.isNone(testDatabaseUrl))("the saved file of a run, against Postgres", () => {
	layer(TestLive, { excludeTestServices: true, concurrent: false })((it) => {
		it.effect("keeps one copy of a loose file for each fingerprint", () =>
			Effect.gen(function* () {
				yield* emptyDatabase

				const sliced = yield* SlicedFileRepository
				const first = yield* sliced.storeLoose(
					looseFile("01902d4e-7a1c-7c3f-bf2a-0000000000f1", "first.gcode.3mf"),
					at,
				)
				const again = yield* sliced.storeLoose(
					looseFile("01902d4e-7a1c-7c3f-bf2a-0000000000f2", "again.gcode.3mf"),
					at,
				)

				expect(again.id).toBe(first.id)
				expect(again.filename).toBe("first.gcode.3mf")
			}),
		)

		it.effect("counts the failed attempts, then keeps the file that was fetched", () =>
			Effect.gen(function* () {
				yield* emptyDatabase

				const runFiles = yield* RunFileRepository
				const sliced = yield* SlicedFileRepository

				expect(yield* runFiles.find(firstSeenAt)).toStrictEqual(Option.none())

				yield* runFiles.saveFailure(firstSeenAt, "timeout", at)
				yield* runFiles.saveFailure(firstSeenAt, "login", at)

				expect(yield* runFiles.find(firstSeenAt)).toStrictEqual(
					Option.some({
						firstSeenAt,
						slicedFileId: Option.none(),
						plateVersionId: Option.none(),
						filaments: [],
						seconds: Option.none(),
						attempts: 2,
						failure: Option.some("login"),
					}),
				)

				const file = yield* sliced.storeLoose(
					looseFile("01902d4e-7a1c-7c3f-bf2a-0000000000f1", "print.gcode.3mf"),
					at,
				)

				yield* runFiles.saveFetched(
					firstSeenAt,
					{
						slicedFileId: file.id,
						plateVersionId: Option.none(),
						filaments: [{ type: "PETG", colour: "#000000FF", grams: Grams.make(4.63) }],
						seconds: Option.some(1163),
					},
					at,
				)

				expect(yield* runFiles.find(firstSeenAt)).toStrictEqual(
					Option.some({
						firstSeenAt,
						slicedFileId: Option.some(file.id),
						plateVersionId: Option.none(),
						filaments: [{ type: "PETG", colour: "#000000FF", grams: 4.63 }],
						seconds: Option.some(1163),
						attempts: 2,
						failure: Option.none(),
					}),
				)
			}),
		)
	})
})
