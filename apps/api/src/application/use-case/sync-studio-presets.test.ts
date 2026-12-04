import { describe, expect, it } from "@effect/vitest"
import { Effect, Fiber, Layer, Option, Ref } from "effect"
import { TestClock } from "effect/testing"
import type { DriverFailure } from "../../domain/models/driver-failure"
import type { Filament } from "../../domain/models/filament"
import { FilamentRepository } from "../../domain/repositories/filament-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { exampleFilament } from "../../domain/services/example-filament"
import type { FailureEntry } from "../../domain/services/failure-log"
import { FileLinks } from "../../domain/services/file-links"
import { IdGenerator } from "../../domain/services/id-generator"
import { PresetSync, PresetSyncLive } from "../../domain/services/preset-sync"
import { PrintStartsInMemory } from "../../domain/services/print-starts"
import { PrinterCommandsInMemory } from "../../domain/services/printer-commands"
import { DriverProgress } from "../../domain/services/printer-control"
import {
	PresetBundlesLive,
	StudioJobs,
	StudioJobsInMemory,
} from "../../domain/services/studio-jobs"
import { signedFileLinks } from "../../infrastructure/files/signed-file-links"
import { memoryFailureLog } from "./fake-failure-log"
import { type FakeDriver, fakePrinterControl, makeFakeDriver } from "./fake-printer-control"
import { buildPresetBundle } from "./studio-jobs"
import {
	checkHourly,
	runPresetSyncs,
	syncStudioPresets,
	watchDriverReach,
} from "./sync-studio-presets"
import { UpdateFilamentInput, updateFilament } from "./update-filament"

const unused = () => Effect.die("not used")

const listedName = "PETG white @Generic PETG"
const filament = exampleFilament({
	limits: Option.some({
		nozzleMinC: 220,
		nozzleMaxC: 260,
		bedMinC: 60,
		bedMaxC: 90,
		maxFlowMm3PerS: Option.some(12),
		basis: "maker",
		source: "the spool's label",
	}),
})

const genericPetg = {
	version: "2.9.0.89",
	settings: {
		name: "Generic PETG",
		setting_id: "GFSG99",
		instantiation: "true",
		filament_id: "GFG99",
		nozzle_temperature: ["255", "255"],
		filament_max_volumetric_speed: ["16"],
	},
}

const dialogOpen: DriverFailure = {
	kind: "DialogOpen",
	message: "Studio shows a dialog the driver did not open",
	retry: "after-fix",
	fix: "Close the dialog in Studio",
}

type World = {
	readonly driver: FakeDriver
	readonly logged: Ref.Ref<ReadonlyArray<FailureEntry>>
}

const withStudio = <A, E, R>(test: (world: World) => Effect.Effect<A, E, R>) =>
	Effect.gen(function* () {
		const driver = yield* makeFakeDriver
		const logged = yield* Ref.make<ReadonlyArray<FailureEntry>>([])
		const filaments = yield* Ref.make<ReadonlyArray<Filament>>([filament])
		let next = 0

		yield* Ref.set(driver.systemPresets, new Map([["Generic PETG", genericPetg]]))

		return yield* test({ driver, logged }).pipe(
			Effect.provide(
				Layer.mergeAll(
					fakePrinterControl(driver),
					StudioJobsInMemory,
					PresetBundlesLive,
					PrinterCommandsInMemory,
					PrintStartsInMemory,
					PresetSyncLive,
					memoryFailureLog(logged),
					Layer.succeed(IdGenerator, {
						nextId: () => Effect.sync(() => `0190000${next++}-0000-7000-8000-000000000000`),
					}),
					Layer.succeed(
						FileLinks,
						signedFileLinks(Option.some("http://ceres:3000"), new Uint8Array(32)),
					),
					Layer.succeed(Transactor, { run: (effect) => effect }),
					Layer.succeed(FilamentRepository, {
						findAll: () => Ref.get(filaments),
						findByKey: unused,
						findByStudioId: unused,
						insert: unused,
						update: () =>
							Ref.get(filaments).pipe(Effect.map((all) => Option.fromNullishOr(all[0]))),
					}),
				),
			),
		)
	})

// Studio's user folder holding exactly what spooled would import, with any settings changed as given.
const studioHolds = (driver: FakeDriver, changed: Readonly<Record<string, unknown>> = {}) =>
	Effect.gen(function* () {
		const { presets } = yield* buildPresetBundle

		yield* Ref.set(
			driver.userFolder,
			new Map(presets.map((preset) => [preset.name, { ...preset.settings, ...changed }])),
		)
	})

const status = PresetSync.use((sync) => sync.status)

const sentKinds = (driver: FakeDriver) =>
	Ref.get(driver.sent).pipe(Effect.map((sent) => sent.map(({ kind }) => kind)))

describe("syncing Studio's presets", () => {
	it.effect("imports nothing and records in sync when Studio already matches", () =>
		withStudio(({ driver }) =>
			Effect.gen(function* () {
				yield* studioHolds(driver)
				yield* syncStudioPresets("hourly")

				const now = yield* status

				expect(yield* Ref.get(driver.sent)).toStrictEqual([])
				expect(now.state).toBe("in-sync")
				expect(Option.map(now.lastCheck, ({ differences }) => differences)).toStrictEqual(
					Option.some([]),
				)
				expect(now.lastImport).toStrictEqual(Option.none())
			}),
		),
	)

	it.effect("imports when one key differs, naming the preset and the key", () =>
		withStudio(({ driver }) =>
			Effect.gen(function* () {
				yield* studioHolds(driver, { nozzle_temperature: ["230", "230"] })

				const sync = yield* Effect.forkChild(syncStudioPresets("filament-changed"))

				yield* TestClock.adjust("1 second")

				const syncing = yield* status

				expect(yield* sentKinds(driver)).toStrictEqual(["presets-import"])
				expect(syncing.state).toBe("syncing")
				expect(Option.map(syncing.lastCheck, ({ differences }) => differences)).toStrictEqual(
					Option.some([{ preset: listedName, keys: ["nozzle_temperature"] }]),
				)

				yield* Ref.set(driver.progress, DriverProgress.Sent())
				yield* TestClock.adjust("2 seconds")
				yield* Fiber.join(sync)

				const synced = yield* status

				expect(synced.state).toBe("in-sync")
				expect(Option.map(synced.lastImport, ({ differences }) => differences)).toStrictEqual(
					Option.some([{ preset: listedName, keys: ["nozzle_temperature"] }]),
				)
			}),
		),
	)

	it.effect("imports a preset Studio lacks altogether, naming it without keys", () =>
		withStudio(({ driver }) =>
			Effect.gen(function* () {
				yield* Effect.forkChild(syncStudioPresets("manual"))
				yield* TestClock.adjust("1 second")

				expect(yield* sentKinds(driver)).toStrictEqual(["presets-import"])
				expect(
					Option.map((yield* status).lastCheck, ({ differences }) => differences),
				).toStrictEqual(Option.some([{ preset: listedName, keys: [] }]))
			}),
		),
	)

	it.effect("never deletes a preset Studio holds and spooled no longer lists", () =>
		withStudio(({ driver }) =>
			Effect.gen(function* () {
				yield* studioHolds(driver)
				yield* Ref.update(
					driver.userFolder,
					(folder) =>
						new Map([...folder, ["Old PLA @BBL X2D 0.4 nozzle", { filament_id: "P1234567" }]]),
				)
				yield* syncStudioPresets("hourly")

				expect(yield* Ref.get(driver.sent)).toStrictEqual([])
				expect((yield* status).state).toBe("in-sync")
			}),
		),
	)

	it.effect("records a dialog in Studio as waiting, and imports on the next trigger", () =>
		withStudio(({ driver }) =>
			Effect.gen(function* () {
				yield* studioHolds(driver, { nozzle_temperature: ["230", "230"] })
				yield* Ref.set(driver.progress, DriverProgress.Failed({ failure: dialogOpen }))

				const first = yield* Effect.forkChild(syncStudioPresets("filament-changed"))

				yield* TestClock.adjust("2 seconds")
				yield* Fiber.join(first)

				const waiting = yield* status

				expect(waiting.state).toBe("failed")
				expect(waiting.lastFailure).toStrictEqual(
					Option.some({
						at: expect.any(Date),
						trigger: "filament-changed",
						error: dialogOpen,
						waiting: true,
					}),
				)

				yield* Ref.set(driver.progress, DriverProgress.Sent())

				const second = yield* Effect.forkChild(syncStudioPresets("hourly"))

				yield* TestClock.adjust("2 seconds")
				yield* Fiber.join(second)

				expect(yield* sentKinds(driver)).toStrictEqual(["presets-import", "presets-import"])
				expect((yield* status).state).toBe("in-sync")
			}),
		),
	)

	it.effect("records a sleeping Mac as waiting without failing", () =>
		withStudio(({ driver }) =>
			Effect.gen(function* () {
				yield* Ref.set(driver.awake, false)
				yield* syncStudioPresets("hourly")

				const asleep = yield* status

				expect(asleep.state).toBe("failed")
				expect(
					Option.map(asleep.lastFailure, ({ error, waiting }) => ({ kind: error.kind, waiting })),
				).toStrictEqual(Option.some({ kind: "DriverUnreachable", waiting: true }))
			}),
		),
	)

	it.effect("keeps out of a Studio job that is still running", () =>
		withStudio(({ driver }) =>
			Effect.gen(function* () {
				yield* StudioJobs.use((jobs) =>
					jobs.begin({
						id: "running",
						kind: "slot-set",
						state: "pending",
						presets: [listedName],
						slot: Option.some("A2"),
						readBack: Option.none(),
						error: Option.none(),
						requestedAt: new Date(0),
						settledAt: Option.none(),
					}),
				)
				yield* syncStudioPresets("hourly")

				expect(yield* Ref.get(driver.comparisons)).toBe(0)
				expect(
					Option.map((yield* status).lastFailure, ({ error, waiting }) => ({
						kind: error.kind,
						waiting,
					})),
				).toStrictEqual(Option.some({ kind: "Busy", waiting: true }))
			}),
		),
	)
})

describe("what starts a preset sync", () => {
	it.effect("a studio filament's change", () =>
		withStudio(({ driver }) =>
			Effect.gen(function* () {
				yield* studioHolds(driver)
				yield* Effect.forkChild(runPresetSyncs)

				const input = UpdateFilamentInput.make({ key: filament.key, brand: "ELEGOO" })

				yield* updateFilament(input)
				yield* TestClock.adjust("1 second")

				expect(yield* Ref.get(driver.comparisons)).toBe(1)
				expect((yield* status).state).toBe("in-sync")
			}),
		),
	)

	it.effect("the start of the server and every hour after", () =>
		withStudio(({ driver }) =>
			Effect.gen(function* () {
				yield* studioHolds(driver)
				yield* Effect.forkChild(runPresetSyncs)
				yield* Effect.forkChild(checkHourly)
				yield* TestClock.adjust("1 second")

				expect(yield* Ref.get(driver.comparisons)).toBe(1)

				yield* TestClock.adjust("59 minutes")

				expect(yield* Ref.get(driver.comparisons)).toBe(1)

				yield* TestClock.adjust("1 minute")

				expect(yield* Ref.get(driver.comparisons)).toBe(2)
			}),
		),
	)

	it.effect("the driver answering again after it could not be reached", () =>
		withStudio(({ driver }) =>
			Effect.gen(function* () {
				yield* studioHolds(driver)
				yield* Ref.set(driver.awake, false)
				yield* Effect.forkChild(runPresetSyncs)
				yield* Effect.forkChild(watchDriverReach)
				yield* TestClock.adjust("2 minutes")

				expect(yield* Ref.get(driver.comparisons)).toBe(0)

				yield* Ref.set(driver.awake, true)
				yield* TestClock.adjust("1 minute")

				expect(yield* Ref.get(driver.comparisons)).toBe(1)
				expect((yield* status).state).toBe("in-sync")

				yield* TestClock.adjust("5 minutes")

				expect(yield* Ref.get(driver.comparisons)).toBe(1)
			}),
		),
	)

	it.effect("a sync that found the Mac asleep, once the driver answers", () =>
		withStudio(({ driver }) =>
			Effect.gen(function* () {
				yield* studioHolds(driver)
				yield* Effect.forkChild(runPresetSyncs)
				yield* Effect.forkChild(watchDriverReach)
				yield* TestClock.adjust("1 second")
				yield* Ref.set(driver.awake, false)
				yield* PresetSync.use((sync) => sync.request("hourly"))
				yield* TestClock.adjust("1 second")
				yield* Ref.set(driver.awake, true)
				yield* TestClock.adjust("1 minute")

				expect(yield* Ref.get(driver.comparisons)).toBe(1)
				expect((yield* status).state).toBe("in-sync")
			}),
		),
	)

	it.effect("one sync for a burst of triggers", () =>
		withStudio(({ driver }) =>
			Effect.gen(function* () {
				yield* studioHolds(driver)

				const sync = yield* PresetSync

				yield* sync.request("filament-changed")
				yield* sync.request("filament-changed")
				yield* sync.request("manual")
				yield* Effect.forkChild(runPresetSyncs)
				yield* TestClock.adjust("1 second")

				expect(yield* Ref.get(driver.comparisons)).toBe(1)
			}),
		),
	)
})
