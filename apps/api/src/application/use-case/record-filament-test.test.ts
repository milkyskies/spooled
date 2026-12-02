import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer, Option } from "effect"
import type { Filament } from "../../domain/models/filament"
import type { StoredFilamentTest } from "../../domain/models/filament-test"
import { PrintJobId } from "../../domain/models/print-job-id"
import { BedKey, FilamentKey, NozzleKey } from "../../domain/models/values"
import { FilamentRepository } from "../../domain/repositories/filament-repository"
import { FilamentTestRepository } from "../../domain/repositories/filament-test-repository"
import { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { exampleFilament } from "../../domain/services/example-filament"
import { describeTests } from "../../domain/services/filament-tests"
import { IdGenerator } from "../../domain/services/id-generator"
import { bed, makeFittedLive, makeFittedStore, nozzle } from "./in-memory-fitted"
import { recordFilamentTest } from "./record-filament-test"

const unused = () => Effect.die("not used")

const left04 = nozzle(1, "left-04", { fits: "left" })
const left06 = nozzle(2, "left-06", { fits: "left", diameterMm: 0.6 })
const oldNozzle = nozzle(3, "old-nozzle", { retiredAt: Option.some(new Date(0)) })
const textured = bed(4, "textured")
const supertack = bed(5, "supertack", { bedType: "Supertack Plate" })
const oldBed = bed(6, "old-bed", { retiredAt: Option.some(new Date(0)) })

const makeTestLive = (stored: Array<StoredFilamentTest>, base: Filament = exampleFilament()) => {
	const read = () => exampleFilament({ ...base, tests: describeTests(stored, base) })

	return Layer.mergeAll(
		makeFittedLive(makeFittedStore([left04, left06, oldNozzle], [textured, supertack, oldBed])),
		Layer.succeed(Transactor, { run: (effect) => effect }),
		Layer.succeed(IdGenerator, {
			nextId: () => Effect.succeed("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10"),
		}),
		Layer.succeed(FilamentRepository, {
			findAll: unused,
			findByKey: (key) =>
				Effect.sync(() => (key === base.key ? Option.some(read()) : Option.none())),
			findByStudioId: unused,
			insert: unused,
			update: unused,
		}),
		Layer.succeed(FilamentTestRepository, {
			findFilamentKey: () => Effect.succeed(Option.some(base.key)),
			insert: (test) =>
				Effect.sync(() => {
					const usedNozzle = test.nozzleId === left04.id ? left04 : left06

					stored.push({
						...test,
						filamentKey: base.key,
						nozzleKey: usedNozzle.key,
						nozzleDiameterMm: usedNozzle.diameterMm,
						bedKey: textured.key,
						bedType: textured.bedType,
						createdAt: new Date(0),
						updatedAt: new Date(0),
					})
				}),
			update: unused,
			remove: unused,
		}),
		Layer.mock(PrintJobRepository, { findById: () => Effect.succeed(Option.none()) }),
	)
}

const record = (
	fields: {
		filamentKey?: string
		position?: "left-nozzle" | "right-nozzle"
		nozzleKey?: string
		bedKey?: string
		printJobId?: Option.Option<PrintJobId>
	} = {},
) =>
	recordFilamentTest({
		filamentKey: FilamentKey.make(fields.filamentKey ?? "elegoo-petg-white"),
		position: fields.position ?? "left-nozzle",
		nozzleKey: NozzleKey.make(fields.nozzleKey ?? "left-04"),
		bedKey: BedKey.make(fields.bedKey ?? "textured"),
		passed: true,
		notes: Option.none(),
		printJobId: fields.printJobId ?? Option.none(),
	})

describe("recordFilamentTest", () => {
	it.effect("copies the settings of the nozzle's diameter and the build plate's type", () =>
		Effect.gen(function* () {
			const test = yield* record()

			expect(test.slicerPreset).toBe("Generic PETG")
			expect(test.nozzleTemperatureC).toEqual(Option.some(245))
			expect(test.bedTemperatureC).toEqual(Option.some(70))
			expect(test.current).toBe(true)
		}).pipe(Effect.provide(makeTestLive([]))),
	)

	it.effect("refuses everything it cannot have been printed with, and stores nothing", () => {
		const stored: Array<StoredFilamentTest> = []

		return Effect.gen(function* () {
			const tags = yield* Effect.forEach(
				[
					record({ filamentKey: "none" }),
					record({ nozzleKey: "none" }),
					record({ nozzleKey: "old-nozzle" }),
					record({ position: "right-nozzle" }),
					record({ bedKey: "none" }),
					record({ bedKey: "old-bed" }),
					record({ nozzleKey: "left-06" }),
					record({ bedKey: "supertack" }),
					record({
						printJobId: Option.some(PrintJobId.make("01902d4e-7a1c-7c3f-bf2a-00000000dead")),
					}),
				],
				(attempt) => Effect.map(Effect.flip(attempt), (error) => error._tag),
			)

			expect(tags).toEqual([
				"FilamentNotFound",
				"NozzleNotFound",
				"NozzleRetired",
				"NozzleDoesNotFit",
				"BedNotFound",
				"BedRetired",
				"FilamentHasNoSettings",
				"FilamentNotUsableOnBed",
				"PrintJobNotFound",
			])
			expect(stored).toEqual([])
		}).pipe(Effect.provide(makeTestLive(stored)))
	})
})
