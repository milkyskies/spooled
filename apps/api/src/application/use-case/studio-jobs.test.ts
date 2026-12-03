import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer, Option, Ref } from "effect"
import { TestClock } from "effect/testing"
import { unzipSync } from "fflate"
import type { DriverFailure } from "../../domain/models/driver-failure"
import { ListedPrinterSlot, SlotName } from "../../domain/models/printer-slot"
import { FilamentRepository } from "../../domain/repositories/filament-repository"
import { PrinterSlotRepository } from "../../domain/repositories/printer-slot-repository"
import { exampleFilament } from "../../domain/services/example-filament"
import type { FailureEntry } from "../../domain/services/failure-log"
import { FileLinks } from "../../domain/services/file-links"
import { IdGenerator } from "../../domain/services/id-generator"
import { DriverProgress } from "../../domain/services/printer-control"
import {
	PresetBundles,
	PresetBundlesLive,
	StudioJobs,
	StudioJobsLive,
} from "../../domain/services/studio-jobs"
import { signedFileLinks } from "../../infrastructure/files/signed-file-links"
import { memoryFailureLog } from "./fake-failure-log"
import { type FakeDriver, fakePrinterControl, makeFakeDriver } from "./fake-printer-control"
import {
	deleteStudioPresets,
	importStudioPresets,
	listStudioPresets,
	setStudioSlot,
} from "./studio-jobs"

const unused = () => Effect.die("not used")

// "PETG white" with its only nozzle setting on Generic PETG, which has no " @" part, so Studio shows it as below.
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

const slotRow = (reportedPresetId: Option.Option<string>) =>
	new ListedPrinterSlot({
		slot: SlotName.make("ams1-2"),
		spoolId: Option.none(),
		reportedMaterial: Option.some("PETG"),
		reportedColourHex: Option.none(),
		reportedPresetId,
		reportedAt: Option.some(new Date(0)),
		emptySince: Option.none(),
		assignment: "auto",
		candidateSpoolIds: [],
		createdAt: new Date(0),
		updatedAt: new Date(0),
		filamentKey: Option.none(),
	})

type World = {
	readonly driver: FakeDriver
	readonly reported: Ref.Ref<Option.Option<string>>
	readonly logged: Ref.Ref<ReadonlyArray<FailureEntry>>
}

const withStudio = <A, E, R>(test: (world: World) => Effect.Effect<A, E, R>) =>
	Effect.gen(function* () {
		const driver = yield* makeFakeDriver
		const reported = yield* Ref.make(Option.none<string>())
		const logged = yield* Ref.make<ReadonlyArray<FailureEntry>>([])
		let next = 0

		return yield* test({ driver, reported, logged }).pipe(
			Effect.provide(
				Layer.mergeAll(
					fakePrinterControl(driver),
					StudioJobsLive,
					PresetBundlesLive,
					memoryFailureLog(logged),
					Layer.succeed(IdGenerator, {
						nextId: () => Effect.sync(() => `0190000${next++}-0000-7000-8000-000000000000`),
					}),
					Layer.succeed(
						FileLinks,
						signedFileLinks(Option.some("http://ceres:3000"), new Uint8Array(32)),
					),
					Layer.succeed(FilamentRepository, {
						findAll: () => Effect.succeed([filament]),
						findByKey: unused,
						findByStudioId: unused,
						insert: unused,
						update: unused,
					}),
					Layer.succeed(PrinterSlotRepository, {
						findAll: () => Ref.get(reported).pipe(Effect.map((id) => [slotRow(id)])),
						unload: unused,
						put: unused,
						save: unused,
					}),
				),
			),
		)
	})

const latestJob = StudioJobs.use((jobs) => jobs.latest)

const stateOfLatest = latestJob.pipe(Effect.map(Option.map(({ state }) => state)))

describe("deleting Studio presets", () => {
	it.effect("refuses a preset spooled still lists, before the driver hears of it", () =>
		withStudio(({ driver }) =>
			Effect.gen(function* () {
				const error = yield* deleteStudioPresets([listedName, "Old PLA"]).pipe(Effect.flip)

				expect(error).toMatchObject({
					_tag: "StudioJobRefused",
					reason: `spooled still lists ${listedName}, so Studio must keep it`,
				})
				expect(yield* Ref.get(driver.sent)).toStrictEqual([])
				expect(yield* latestJob).toStrictEqual(Option.none())
			}),
		),
	)

	it.effect(
		"sends a delete of presets spooled no longer lists, and confirms when the driver read the folder back",
		() =>
			withStudio(({ driver }) =>
				Effect.gen(function* () {
					const job = yield* deleteStudioPresets(["Old PLA @BBL X2D 0.4 nozzle"])

					yield* TestClock.adjust("1 second")

					expect(job.state).toBe("pending")
					expect(yield* Ref.get(driver.sent)).toStrictEqual([
						{ kind: "presets-delete", names: ["Old PLA @BBL X2D 0.4 nozzle"] },
					])

					yield* Ref.set(driver.progress, DriverProgress.Sent())
					yield* TestClock.adjust("2 seconds")

					expect(yield* stateOfLatest).toStrictEqual(Option.some("confirmed"))
				}),
			),
	)

	it.effect("fails with the driver's SelectionMismatch and logs it", () =>
		withStudio(({ driver, logged }) =>
			Effect.gen(function* () {
				const mismatch: DriverFailure = {
					kind: "SelectionMismatch",
					message: "Studio ticked other presets than asked",
					retry: "after-fix",
					fix: "Look at Studio's preset manager",
					detail: { asked: "Old PLA", ticked: "Old PLA, GENESIS PLA+ 黒" },
				}

				yield* deleteStudioPresets(["Old PLA"])
				yield* Ref.set(driver.progress, DriverProgress.Failed({ failure: mismatch }))
				yield* TestClock.adjust("2 seconds")

				expect(Option.flatMap(yield* latestJob, ({ error }) => error)).toStrictEqual(
					Option.some(mismatch),
				)
				expect(yield* Ref.get(logged)).toStrictEqual([
					{
						source: "driver",
						context: { kind: "presets-delete", names: ["Old PLA"] },
						failure: mismatch,
					},
				])
			}),
		),
	)
})

describe("setting a slot's preset", () => {
	it.effect(
		"stays pending after Studio closed its popup, and confirms once the AMS report shows the preset's filament id",
		() =>
			withStudio(({ driver, reported }) =>
				Effect.gen(function* () {
					const job = yield* setStudioSlot("A2", listedName)

					yield* TestClock.adjust("1 second")

					expect(job.state).toBe("pending")
					expect(yield* Ref.get(driver.sent)).toStrictEqual([
						{ kind: "slot-set", slot: "A2", preset: listedName },
					])

					yield* Ref.set(driver.progress, DriverProgress.Sent())
					yield* TestClock.adjust("3 seconds")

					expect(yield* stateOfLatest).toStrictEqual(Option.some("pending"))

					yield* Ref.set(reported, Option.some(filament.studioId))
					yield* TestClock.adjust("1 second")

					expect(yield* stateOfLatest).toStrictEqual(Option.some("confirmed"))
				}),
			),
	)

	it.effect("fails as NotConfirmed when no report shows the preset within 20 seconds", () =>
		withStudio(({ driver, reported, logged }) =>
			Effect.gen(function* () {
				yield* Ref.set(reported, Option.some("GFG99"))
				yield* setStudioSlot("A2", listedName)
				yield* Ref.set(driver.progress, DriverProgress.Sent())
				yield* TestClock.adjust("18 seconds")

				expect(yield* stateOfLatest).toStrictEqual(Option.some("pending"))

				yield* TestClock.adjust("3 seconds")

				const failure = Option.flatMap(yield* latestJob, ({ error }) => error)

				expect(failure).toMatchObject(
					Option.some({
						kind: "NotConfirmed",
						message: `The printer did not report A2 as ${listedName}`,
						retry: "safe",
					}),
				)
				expect((yield* Ref.get(logged)).map(({ failure }) => failure.kind)).toStrictEqual([
					"NotConfirmed",
				])
			}),
		),
	)

	it.effect("confirms a preset only Studio holds by the filament id Studio gave it", () =>
		withStudio(({ driver, reported }) =>
			Effect.gen(function* () {
				yield* Ref.set(driver.held, [{ name: "Owner's PLA", filamentId: Option.some("P1234567") }])
				yield* setStudioSlot("A2", "Owner's PLA")
				yield* Ref.set(driver.progress, DriverProgress.Sent())
				yield* Ref.set(reported, Option.some("P1234567"))
				yield* TestClock.adjust("3 seconds")

				expect(yield* stateOfLatest).toStrictEqual(Option.some("confirmed"))
			}),
		),
	)

	it.effect("refuses a preset neither spooled nor Studio knows", () =>
		withStudio(({ driver }) =>
			Effect.gen(function* () {
				const error = yield* setStudioSlot("A2", "Nobody's PLA").pipe(Effect.flip)

				expect(error._tag).toBe("StudioJobRefused")
				expect(yield* Ref.get(driver.sent)).toStrictEqual([])
			}),
		),
	)
})

describe("importing Studio presets", () => {
	it.effect(
		"builds the bundle on Studio's base preset within the filament's limits, and links the driver to it",
		() =>
			withStudio(({ driver }) =>
				Effect.gen(function* () {
					yield* Ref.set(
						driver.systemPresets,
						new Map([
							[
								"Generic PETG",
								{
									version: "2.9.0.89",
									settings: {
										name: "Generic PETG",
										setting_id: "GFSG99",
										instantiation: "true",
										filament_id: "GFG99",
										nozzle_temperature: ["255", "255"],
										filament_max_volumetric_speed: ["16"],
										filament_flush_temp: ["0", "270"],
									},
								},
							],
						]),
					)

					const job = yield* importStudioPresets

					yield* TestClock.adjust("1 second")
					const sent = yield* Ref.get(driver.sent)
					const fileUrl = sent[0]?.kind === "presets-import" ? sent[0].fileUrl : ""

					expect(job.presets).toStrictEqual([listedName])
					expect(fileUrl).toMatch(
						new RegExp(
							`^http://ceres:3000/api/preset-bundles/${job.id}/spooled\\.bbsflmt\\?expires=`,
							"u",
						),
					)

					const bytes = yield* PresetBundles.use((bundles) => bundles.get(job.id))
					const files = unzipSync(Option.getOrElse(bytes, () => new Uint8Array()))
					const preset = JSON.parse(new TextDecoder().decode(files[`${listedName}.json`]))

					expect(preset).toStrictEqual({
						name: listedName,
						filament_id: filament.studioId,
						nozzle_temperature: ["245", "245"],
						nozzle_temperature_initial_layer: ["245"],
						textured_plate_temp: ["70"],
						textured_plate_temp_initial_layer: ["70"],
						nozzle_temperature_range_low: ["220"],
						nozzle_temperature_range_high: ["260"],
						filament_max_volumetric_speed: ["12"],
						filament_flush_temp: ["0", "260"],
						filament_settings_id: [listedName],
						from: "User",
						inherits: "",
						version: "2.9.0.89",
						filament_vendor: ["ELEGOO"],
					})
				}),
			),
	)

	it.effect("refuses when Studio has no base preset of that name", () =>
		withStudio(({ driver }) =>
			Effect.gen(function* () {
				const error = yield* importStudioPresets.pipe(Effect.flip)

				expect(error).toMatchObject({
					_tag: "StudioJobRefused",
					reason: "Bambu Studio has no preset named Generic PETG",
				})
				expect(yield* Ref.get(driver.sent)).toStrictEqual([])
			}),
		),
	)
})

describe("listing Studio presets", () => {
	it.effect("names the presets with a spooled-style id that spooled no longer lists", () =>
		withStudio(({ driver }) =>
			Effect.gen(function* () {
				yield* Ref.set(driver.held, [
					{ name: listedName, filamentId: Option.some(filament.studioId) },
					{ name: "Old PLA @BBL X2D 0.4 nozzle", filamentId: Option.some("Pdeadbee") },
					{ name: "Bambu PLA tweak", filamentId: Option.some("GFA00") },
				])

				const presets = yield* listStudioPresets

				expect(presets.listed).toStrictEqual([listedName])
				expect(presets.leftOver).toStrictEqual(["Old PLA @BBL X2D 0.4 nozzle"])
			}),
		),
	)
})
