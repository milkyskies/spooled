import { randomBytes } from "node:crypto"
import { describe, expect, layer } from "@effect/vitest"
import { Effect, Option } from "effect"
import { strToU8 } from "fflate"
import { CreateDesignInput, createDesign } from "../../application/use-case/create-design"
import { CreateFilamentInput, createFilament } from "../../application/use-case/create-filament"
import { CreatePlateInput, createPlate } from "../../application/use-case/create-plate"
import { getPrintJobSlicedFile } from "../../application/use-case/get-print-job-sliced-file"
import { getSlicedFile } from "../../application/use-case/get-sliced-file"
import { listPlateSlicedFiles } from "../../application/use-case/list-plate-sliced-files"
import { RecordPrintJobInput, recordPrintJob } from "../../application/use-case/record-print-job"
import { storeSlicedFile } from "../../application/use-case/store-sliced-file"
import { exampleSlicedFile } from "../../domain/services/example-sliced-file"
import { decoded, emptyDatabase, TestLive, testDatabaseUrl } from "./test-database"

const addDesign = decoded(CreateDesignInput, createDesign)
const addFilament = decoded(CreateFilamentInput, createFilament)
const addPlate = decoded(CreatePlateInput, createPlate)
const recordJob = decoded(RecordPrintJobInput, recordPrintJob)

const slice = (gcode: string, wrapper = "w") =>
	exampleSlicedFile({ gcode, model: "hook", extra: { "Metadata/slice_info.config": wrapper } })

const setUp = Effect.gen(function* () {
	yield* emptyDatabase
	yield* addDesign({ slug: "hooks", name: "Hooks" })
	yield* addFilament({
		key: "petg-white",
		productLine: "petg-white",
		name: "PETG white",
		brand: "ELEGOO",
		material: "PETG",
	})

	return yield* addPlate({ designSlug: "hooks", name: "body", outputs: [], filaments: [] })
})

const printAt = (startedAt: string) =>
	recordJob({
		startedAt,
		plate: "body",
		designSlug: "hooks",
		outcome: "failed",
		purpose: "stock",
		filaments: [],
	})

describe.skipIf(Option.isNone(testDatabaseUrl))("stored sliced files, against Postgres", () => {
	layer(TestLive, { excludeTestServices: true, concurrent: false })((it) => {
		it.effect("keeps one copy of a slice that arrives twice in a new wrapper", () =>
			Effect.gen(function* () {
				const plate = yield* setUp
				const first = yield* storeSlicedFile({
					plateId: plate.id,
					filename: "body.gcode.3mf",
					bytes: slice("G1 X1\n", "monday"),
				})
				const second = yield* storeSlicedFile({
					plateId: plate.id,
					filename: "body-again.gcode.3mf",
					bytes: slice("G1 X1\n", "tuesday"),
				})

				expect(first.alreadyStored).toBe(false)
				expect(second.alreadyStored).toBe(true)
				expect(second.file.id).toBe(first.file.id)
				expect(yield* listPlateSlicedFiles({ plateId: plate.id })).toHaveLength(1)
				expect((yield* getSlicedFile({ id: first.file.id })).bytes).toStrictEqual(
					slice("G1 X1\n", "monday"),
				)
			}),
		)

		it.effect("reads back a sliced file larger than one default Postgres message", () =>
			Effect.gen(function* () {
				const plate = yield* setUp
				const bytes = slice(randomBytes(24 * 1024 * 1024).toString("base64"))
				const stored = yield* storeSlicedFile({
					plateId: plate.id,
					filename: "big.gcode.3mf",
					bytes,
				})

				expect(bytes.length).toBeGreaterThan(16 * 1024 * 1024)
				const read = (yield* getSlicedFile({ id: stored.file.id })).bytes

				// Buffer.equals, because a deep equal walks 24 MB one element at a time.
				expect(Buffer.from(read).equals(Buffer.from(bytes))).toBe(true)
			}),
		)

		it.effect("links a print to the slice its plate had when the print started", () =>
			Effect.gen(function* () {
				const plate = yield* setUp
				const early = yield* printAt("2020-01-01T00:00:00Z")
				const first = yield* storeSlicedFile({
					plateId: plate.id,
					filename: "a.3mf",
					bytes: slice("G1 X1\n"),
				})
				const middle = yield* printAt("2999-01-01T00:00:00Z")

				expect(Option.isNone(yield* getPrintJobSlicedFile({ id: early.id }))).toBe(true)
				expect(
					Option.map(yield* getPrintJobSlicedFile({ id: middle.id }), (file) => file.id),
				).toStrictEqual(Option.some(first.file.id))
			}),
		)

		it.effect("refuses a file that is not a sliced 3MF", () =>
			Effect.gen(function* () {
				const plate = yield* setUp
				const error = yield* Effect.flip(
					storeSlicedFile({ plateId: plate.id, filename: "x", bytes: strToU8("hello") }),
				)

				expect(error._tag).toBe("UnsupportedSlicedFile")
			}),
		)
	})
})
