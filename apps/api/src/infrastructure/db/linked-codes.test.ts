import { describe, expect, layer } from "@effect/vitest"
import { Deferred, Effect, Fiber, Option } from "effect"
import { applyFittedReport } from "../../application/use-case/apply-fitted-report"
import { CreateBedInput, createBed } from "../../application/use-case/create-bed"
import { CreateNozzleInput, createNozzle } from "../../application/use-case/create-nozzle"
import { linkPrintedCodes } from "../../application/use-case/link-printed-codes"
import { SetFittedInput, setFitted } from "../../application/use-case/set-fitted"
import { BedRepository } from "../../domain/repositories/bed-repository"
import { DbError } from "../../domain/repositories/db-error"
import { NozzleRepository } from "../../domain/repositories/nozzle-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { DatabaseTestLive, decoded, emptyDatabase, testDatabaseUrl } from "./test-database"

const addNozzle = decoded(CreateNozzleInput, createNozzle)
const addBed = decoded(CreateBedInput, createBed)
const choose = decoded(SetFittedInput, setFitted)

const report = applyFittedReport({
	nozzles: [
		{
			position: "left-nozzle",
			diameterMm: Option.some(0.4),
			type: Option.some("HS01"),
			serial: Option.some("N-1"),
		},
	],
	bedId: Option.some("P0101"),
})

// A printer that has reported its codes, and an owner who has chosen the first nozzle and plate.
const chosenSetup = Effect.gen(function* () {
	yield* emptyDatabase
	yield* addNozzle({
		key: "chosen",
		name: "Chosen",
		diameterMm: 0.4,
		flow: "standard",
		material: "Hardened steel",
		fits: "left",
	})

	for (const key of ["first", "second"]) {
		yield* addBed({ key, name: key, bedType: "Textured PEI Plate" })
	}

	yield* report
	yield* choose({ position: "left-nozzle", key: "chosen" })
	yield* choose({ position: "bed", key: "first" })
})

const savedCodes = Effect.gen(function* () {
	const nozzles = yield* NozzleRepository
	const beds = yield* BedRepository
	const serials = (yield* nozzles.findAll()).map(({ key, serial }) => [
		key,
		Option.getOrNull(serial),
	])
	const plateCodes = (yield* beds.findAll()).map(({ key, reportedId }) => [
		key,
		Option.getOrNull(reportedId),
	])

	return Object.fromEntries([...serials, ...plateCodes])
})

describe.skipIf(Option.isNone(testDatabaseUrl))("linking printed codes, against Postgres", () => {
	// The tests share one database, so they run one at a time.
	layer(DatabaseTestLive, { excludeTestServices: true, concurrent: false })((it) => {
		it.effect("saves the codes once, and lets a second plate hold the same one", () =>
			Effect.gen(function* () {
				yield* chosenSetup
				yield* linkPrintedCodes

				expect(yield* savedCodes).toStrictEqual({ chosen: "N-1", first: "P0101", second: null })

				const again = yield* linkPrintedCodes

				expect(again).toStrictEqual({
					leftNozzleId: Option.none(),
					rightNozzleId: Option.none(),
					bedId: Option.none(),
				})

				yield* choose({ position: "bed", key: "second" })
				yield* linkPrintedCodes

				expect(yield* savedCodes).toStrictEqual({ chosen: "N-1", first: "P0101", second: "P0101" })
			}),
		)

		it.effect("saves no code at all when one of them cannot be saved", () =>
			Effect.gen(function* () {
				yield* chosenSetup

				const beds = yield* BedRepository
				const failed = yield* linkPrintedCodes.pipe(
					Effect.provideService(BedRepository, {
						...beds,
						update: () => Effect.fail(new DbError({ cause: "the plate was not saved" })),
					}),
					Effect.flip,
				)

				expect(failed._tag).toBe("DbError")
				expect(yield* savedCodes).toStrictEqual({ chosen: null, first: null, second: null })
			}),
		)

		it.effect("waits for a choice being made, and saves the code on the newly chosen plate", () =>
			Effect.gen(function* () {
				yield* chosenSetup

				const transactor = yield* Transactor
				const chosen = yield* Deferred.make<void>()
				const release = yield* Deferred.make<void>()
				const choosing = yield* transactor
					.run(
						choose({ position: "bed", key: "second" }).pipe(
							Effect.andThen(Deferred.succeed(chosen, undefined)),
							Effect.andThen(Deferred.await(release)),
						),
					)
					.pipe(Effect.forkChild)

				yield* Deferred.await(chosen)

				const linking = yield* Effect.forkChild(linkPrintedCodes)

				yield* Effect.sleep("300 millis")

				expect(linking.pollUnsafe()).toBeUndefined()

				yield* Deferred.succeed(release, undefined)
				yield* Fiber.join(choosing)
				yield* Fiber.join(linking)

				expect(yield* savedCodes).toStrictEqual({ chosen: "N-1", first: null, second: "P0101" })
			}),
		)
	})
})
