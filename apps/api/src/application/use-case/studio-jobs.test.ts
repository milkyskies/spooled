import { describe, expect, it } from "@effect/vitest"
import { DateTime, Effect, Layer, Option, Ref } from "effect"
import { TestClock } from "effect/testing"
import { unzipSync } from "fflate"
import type { DriverFailure } from "../../domain/models/driver-failure"
import { ListedPrinterSlot, SlotName } from "../../domain/models/printer-slot"
import { ListedSpool, type SpoolId } from "../../domain/models/spool"
import { type NozzleRange, TrayReport } from "../../domain/models/tray-report"
import { BedRepository } from "../../domain/repositories/bed-repository"
import { FilamentRepository } from "../../domain/repositories/filament-repository"
import { FittedRepository } from "../../domain/repositories/fitted-repository"
import { NozzleRepository } from "../../domain/repositories/nozzle-repository"
import { PrinterSlotRepository } from "../../domain/repositories/printer-slot-repository"
import { SpoolRepository } from "../../domain/repositories/spool-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { TrayProfileRepository } from "../../domain/repositories/tray-profile-repository"
import { exampleFilament } from "../../domain/services/example-filament"
import type { FailureEntry } from "../../domain/services/failure-log"
import { FileLinks } from "../../domain/services/file-links"
import { IdGenerator } from "../../domain/services/id-generator"
import { DriverProgress } from "../../domain/services/printer-control"
import {
	PresetBundles,
	PresetBundlesLive,
	StudioJobs,
	StudioJobsInMemory,
} from "../../domain/services/studio-jobs"
import { TrayReadings, TrayReadingsLive } from "../../domain/services/tray-readings"
import { signedFileLinks } from "../../infrastructure/files/signed-file-links"
import { applyTrayReport } from "./apply-tray-report"
import { assignSpool } from "./assign-spool"
import { exampleSpool } from "./example-records"
import { memoryFailureLog } from "./fake-failure-log"
import { type FakeDriver, fakePrinterControl, makeFakeDriver } from "./fake-printer-control"
import {
	deleteStudioPresets,
	getStudioSlotWrites,
	importStudioPresets,
	listStudioPresets,
	setStudioSlot,
	setStudioSlotFrom,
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

const slotRow = (
	reportedPresetId: Option.Option<string>,
	emptySince: Option.Option<Date> = Option.none(),
) =>
	new ListedPrinterSlot({
		slot: SlotName.make("ams1-2"),
		spoolId: Option.none(),
		reportedMaterial: Option.some("PETG"),
		reportedColourHex: Option.none(),
		reportedPresetId,
		reportedAt: Option.some(new Date(0)),
		emptySince,
		assignment: "auto",
		candidateSpoolIds: [],
		createdAt: new Date(0),
		updatedAt: new Date(0),
		filamentKey: Option.none(),
	})

const spool = exampleSpool({ filamentId: filament.id })

type World = {
	readonly driver: FakeDriver
	readonly reported: Ref.Ref<Option.Option<string>>
	readonly emptySince: Ref.Ref<Option.Option<Date>>
	readonly logged: Ref.Ref<ReadonlyArray<FailureEntry>>
	readonly chosen: Ref.Ref<ReadonlyArray<readonly [string, Option.Option<SpoolId>]>>
	readonly learned: Ref.Ref<number>
	readonly saved: Ref.Ref<number>
}

const withStudio = <A, E, R>(test: (world: World) => Effect.Effect<A, E, R>) =>
	Effect.gen(function* () {
		const driver = yield* makeFakeDriver
		const reported = yield* Ref.make(Option.none<string>())
		const emptySince = yield* Ref.make(Option.none<Date>())
		const logged = yield* Ref.make<ReadonlyArray<FailureEntry>>([])
		const chosen = yield* Ref.make<ReadonlyArray<readonly [string, Option.Option<SpoolId>]>>([])
		const learned = yield* Ref.make(0)
		const saved = yield* Ref.make(0)
		let next = 0

		return yield* test({ driver, reported, emptySince, logged, chosen, learned, saved }).pipe(
			Effect.provide(
				Layer.mergeAll(
					fakePrinterControl(driver),
					StudioJobsInMemory,
					TrayReadingsLive,
					PresetBundlesLive,
					Layer.succeed(Transactor, { run: (effect) => effect }),
					Layer.succeed(TrayProfileRepository, {
						find: () => Effect.succeed(Option.none()),
						save: () => Ref.update(learned, (count) => count + 1),
					}),
					Layer.succeed(SpoolRepository, {
						findAll: () =>
							Effect.succeed([new ListedSpool({ ...spool, filamentKey: filament.key })]),
						findById: (id) => Effect.succeed(id === spool.id ? Option.some(spool) : Option.none()),
						findForUpdate: (id) =>
							Effect.succeed(id === spool.id ? Option.some(spool) : Option.none()),
						insert: unused,
						changeGrams: unused,
						findChanges: unused,
						update: unused,
					}),
					Layer.succeed(FittedRepository, {
						lock: unused,
						findNozzles: unused,
						findBed: unused,
						saveNozzles: unused,
						saveBed: unused,
					}),
					Layer.succeed(NozzleRepository, {
						findAll: unused,
						findByKey: unused,
						insert: unused,
						update: unused,
					}),
					Layer.succeed(BedRepository, {
						findAll: unused,
						findByKey: unused,
						insert: unused,
						update: unused,
					}),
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
						findAll: () =>
							Effect.all([Ref.get(reported), Ref.get(emptySince)]).pipe(
								Effect.map(([id, since]) => [slotRow(id, since)]),
							),
						unload: () => Effect.void,
						put: (slot, spoolId) =>
							Ref.update(chosen, (all) => [...all, [slot, spoolId] as const]).pipe(
								Effect.as(slotRow(Option.none())),
							),
						save: () => Ref.update(saved, (count) => count + 1),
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

const slotA2 = SlotName.make("ams1-2")

type Tray = {
	readonly material: string
	readonly presetId: string
	readonly colour?: string
	readonly range?: NozzleRange
}

const printerReports = (tray: Tray) =>
	Effect.gen(function* () {
		const at = yield* DateTime.nowAsDate

		yield* TrayReadings.use((readings) =>
			readings.record(
				{
					trays: [
						TrayReport.Filled({
							slot: slotA2,
							material: Option.some(tray.material),
							colourHex: Option.fromNullishOr(tray.colour),
							presetId: Option.some(tray.presetId),
							...(tray.range === undefined ? {} : { nozzleRange: Option.some(tray.range) }),
						}),
					],
					vacated: [],
				},
				at,
			),
		)
	})

const failureOfLatest = latestJob.pipe(Effect.map(Option.flatMap(({ error }) => error)))

const blackPla = { material: "PLA", presetId: "GFA00", colour: "#0a2989" }
const spooledPetg = { material: "PETG", presetId: filament.studioId, colour: "#0a2989" }

describe("setting a slot and reading it back", () => {
	it.effect(
		"stays pending after Studio closed its popup, and confirms once the slot's report shows the preset's filament id and material",
		() =>
			withStudio(({ driver }) =>
				Effect.gen(function* () {
					yield* printerReports(blackPla)

					const job = yield* setStudioSlot("A2", { kind: "preset", preset: listedName })

					yield* TestClock.adjust("1 second")

					expect(job.state).toBe("pending")
					expect(yield* Ref.get(driver.sent)).toStrictEqual([
						{ kind: "slot-set", slot: "A2", preset: listedName },
					])

					yield* Ref.set(driver.progress, DriverProgress.Sent())
					yield* TestClock.adjust("3 seconds")

					expect(yield* stateOfLatest).toStrictEqual(Option.some("pending"))

					yield* printerReports({ ...spooledPetg, range: { minC: 220, maxC: 260 } })
					yield* TestClock.adjust("1 second")

					const settled = yield* latestJob

					expect(Option.map(settled, ({ state }) => state)).toStrictEqual(Option.some("confirmed"))
					expect(
						Option.flatMap(settled, ({ readBack }) =>
							Option.flatMap(readBack, ({ reported }) => reported),
						).pipe(Option.flatMap(({ filamentId }) => filamentId)),
					).toStrictEqual(Option.some(filament.studioId))
				}),
			),
	)

	it.effect("fails as SlotUnchanged when the printer keeps reporting the old filament", () =>
		withStudio(({ driver, logged }) =>
			Effect.gen(function* () {
				yield* printerReports(blackPla)
				yield* setStudioSlot("A2", { kind: "preset", preset: listedName })
				yield* Ref.set(driver.progress, DriverProgress.Sent())
				yield* TestClock.adjust("2 seconds")
				yield* printerReports(blackPla)
				yield* TestClock.adjust("17 seconds")

				expect(yield* stateOfLatest).toStrictEqual(Option.some("pending"))

				yield* TestClock.adjust("3 seconds")

				expect(yield* failureOfLatest).toMatchObject(
					Option.some({
						kind: "SlotUnchanged",
						message: "The printer kept PLA in A2",
						retry: "safe",
					}),
				)
				expect((yield* Ref.get(logged)).map(({ failure }) => failure.kind)).toStrictEqual([
					"SlotUnchanged",
				])
			}),
		),
	)

	it.effect(
		"fails at once as SlotColourLost when the slot took the filament but its colour came back as 000000",
		() =>
			withStudio(({ driver }) =>
				Effect.gen(function* () {
					yield* printerReports(blackPla)
					yield* setStudioSlot("A2", { kind: "preset", preset: listedName })
					yield* Ref.set(driver.progress, DriverProgress.Sent())
					yield* TestClock.adjust("1 second")
					yield* printerReports({
						material: "PETG",
						presetId: filament.studioId,
						colour: "#000000",
					})
					yield* TestClock.adjust("2 seconds")

					expect(yield* failureOfLatest).toMatchObject(
						Option.some({
							kind: "SlotColourLost",
							message: `A2 took ${listedName}, but its colour came back as 000000`,
							retry: "after-fix",
						}),
					)
				}),
			),
	)

	it.effect(
		"fails as SlotTemperaturesDiffer when the slot reports another nozzle range than spooled holds",
		() =>
			withStudio(({ driver }) =>
				Effect.gen(function* () {
					yield* printerReports(blackPla)
					yield* setStudioSlot("A2", { kind: "preset", preset: listedName })
					yield* Ref.set(driver.progress, DriverProgress.Sent())
					yield* TestClock.adjust("1 second")
					yield* printerReports({ ...spooledPetg, range: { minC: 190, maxC: 230 } })
					yield* TestClock.adjust("21 seconds")

					expect(yield* failureOfLatest).toMatchObject(
						Option.some({
							kind: "SlotTemperaturesDiffer",
							message: `A2 took ${listedName} with 190–230 °C, not 220–260 °C`,
							retry: "after-fix",
						}),
					)
				}),
			),
	)

	it.effect("fails as NotConfirmed when no report of the slot arrives within 20 seconds", () =>
		withStudio(({ driver }) =>
			Effect.gen(function* () {
				yield* TestClock.adjust("1 second")
				yield* printerReports(blackPla)
				yield* TestClock.adjust("1 second")
				yield* setStudioSlot("A2", { kind: "preset", preset: listedName })
				yield* Ref.set(driver.progress, DriverProgress.Sent())
				yield* TestClock.adjust("22 seconds")

				expect(yield* failureOfLatest).toMatchObject(
					Option.some({
						kind: "NotConfirmed",
						message: `The printer sent no report of A2 after Studio set it to ${listedName}`,
						retry: "safe",
					}),
				)
			}),
		),
	)

	it.effect("confirms a preset only Studio holds by the filament id Studio gave it", () =>
		withStudio(({ driver }) =>
			Effect.gen(function* () {
				yield* Ref.set(driver.held, [{ name: "Owner's PLA", filamentId: Option.some("P1234567") }])
				yield* printerReports(blackPla)
				yield* setStudioSlot("A2", { kind: "preset", preset: "Owner's PLA" })
				yield* Ref.set(driver.progress, DriverProgress.Sent())
				yield* printerReports({ ...blackPla, presetId: "P1234567" })
				yield* TestClock.adjust("3 seconds")

				expect(yield* stateOfLatest).toStrictEqual(Option.some("confirmed"))
			}),
		),
	)

	it.effect("refuses a preset neither spooled nor Studio knows", () =>
		withStudio(({ driver }) =>
			Effect.gen(function* () {
				const error = yield* setStudioSlot("A2", { kind: "preset", preset: "Nobody's PLA" }).pipe(
					Effect.flip,
				)

				expect(error._tag).toBe("StudioJobRefused")
				expect(yield* Ref.get(driver.sent)).toStrictEqual([])
			}),
		),
	)

	it.effect("refuses an AMS slot that holds no spool", () =>
		withStudio(({ driver }) =>
			Effect.gen(function* () {
				yield* TrayReadings.use((readings) =>
					readings.record(
						{ trays: [TrayReport.Empty({ slot: slotA2 })], vacated: [] },
						new Date(0),
					),
				)

				const error = yield* setStudioSlot("A2", { kind: "preset", preset: listedName }).pipe(
					Effect.flip,
				)

				expect(error).toMatchObject({
					_tag: "StudioJobRefused",
					reason: "A2 holds no spool, so there is nothing to name on the printer",
				})
				expect(yield* Ref.get(driver.sent)).toStrictEqual([])
			}),
		),
	)

	it.effect("refuses a spool for a slot that is waiting to release its spool after a restart", () =>
		withStudio(({ driver, emptySince, chosen }) =>
			Effect.gen(function* () {
				yield* Ref.set(emptySince, Option.some(new Date(0)))

				const error = yield* setStudioSlotFrom({ slot: "A2", spoolId: spool.id }).pipe(Effect.flip)

				expect(error).toMatchObject({
					_tag: "StudioJobRefused",
					reason: "A2 holds no spool, so there is nothing to name on the printer",
				})
				expect(yield* Ref.get(chosen)).toStrictEqual([])
				expect(yield* Ref.get(driver.sent)).toStrictEqual([])
			}),
		),
	)

	it.effect("refuses a spool for a slot the printer last reported empty", () =>
		withStudio(({ driver, chosen }) =>
			Effect.gen(function* () {
				yield* TrayReadings.use((readings) =>
					readings.record({ trays: [], vacated: [slotA2] }, new Date(0)),
				)

				const error = yield* setStudioSlotFrom({ slot: "A2", spoolId: spool.id }).pipe(Effect.flip)

				expect(error._tag).toBe("StudioJobRefused")
				expect(yield* Ref.get(chosen)).toStrictEqual([])
				expect(yield* Ref.get(driver.sent)).toStrictEqual([])
			}),
		),
	)

	it.effect(
		"sets a spool's slot to the spool's preset, records the spool there, and lists the write by slot",
		() =>
			withStudio(({ driver, chosen }) =>
				Effect.gen(function* () {
					yield* printerReports(blackPla)

					const job = yield* setStudioSlotFrom({ slot: "A2", spoolId: spool.id })

					expect(job.presets).toStrictEqual([listedName])
					expect(yield* Ref.get(chosen)).toStrictEqual([[slotA2, Option.some(spool.id)]])

					yield* Ref.set(driver.progress, DriverProgress.Sent())
					yield* printerReports(spooledPetg)
					yield* TestClock.adjust("2 seconds")

					const writes = yield* getStudioSlotWrites

					expect(writes.map(({ slot, state }) => [slot, state])).toStrictEqual([
						[Option.some("A2"), "confirmed"],
					])
					expect(
						writes.flatMap(({ readBack }) =>
							Option.toArray(Option.flatMap(readBack, ({ spoolId }) => spoolId)),
						),
					).toStrictEqual([spool.id])
				}),
			),
	)

	it.effect("refuses a slot named with both a preset and a spool", () =>
		withStudio(() =>
			Effect.gen(function* () {
				const error = yield* setStudioSlotFrom({
					slot: "A2",
					preset: listedName,
					spoolId: spool.id,
				}).pipe(Effect.flip)

				expect(error._tag).toBe("StudioJobRefused")
			}),
		),
	)
})

const busy: DriverFailure = {
	kind: "Busy",
	message: "Another Studio command is still running",
	retry: "safe",
}

const assignToA2 = assignSpool({ slot: slotA2, spoolId: Option.some(spool.id) })

const slotSetsSent = (driver: FakeDriver) =>
	Ref.get(driver.sent).pipe(Effect.map((sent) => sent.filter(({ kind }) => kind === "slot-set")))

describe("assigning a spool sets the slot on the printer by itself", () => {
	it.effect(
		"sends the slot-set when the slot's report differs, and records the spool without learning the tray",
		() =>
			withStudio(({ driver, chosen, learned }) =>
				Effect.gen(function* () {
					yield* printerReports(blackPla)
					yield* assignToA2
					yield* TestClock.adjust("1 second")

					expect(yield* slotSetsSent(driver)).toStrictEqual([
						{ kind: "slot-set", slot: "A2", preset: listedName },
					])
					expect(yield* Ref.get(chosen)).toStrictEqual([[slotA2, Option.some(spool.id)]])
					expect(yield* Ref.get(learned)).toBe(0)

					yield* Ref.set(driver.progress, DriverProgress.Sent())
					yield* printerReports(spooledPetg)
					yield* TestClock.adjust("2 seconds")

					expect(yield* stateOfLatest).toStrictEqual(Option.some("confirmed"))
				}),
			),
	)

	it.effect(
		"sends nothing when the slot already reports the spool's filament id and material",
		() =>
			withStudio(({ driver, chosen }) =>
				Effect.gen(function* () {
					yield* printerReports(spooledPetg)
					yield* assignToA2
					yield* TestClock.adjust("30 seconds")

					expect(yield* slotSetsSent(driver)).toStrictEqual([])
					expect(yield* latestJob).toStrictEqual(Option.none())
					expect(yield* Ref.get(chosen)).toStrictEqual([[slotA2, Option.some(spool.id)]])
				}),
			),
	)

	it.effect("waits out a Busy driver a few seconds apart, then sets the slot", () =>
		withStudio(({ driver }) =>
			Effect.gen(function* () {
				yield* printerReports(blackPla)
				yield* Ref.set(driver.progress, DriverProgress.Failed({ failure: busy }))
				yield* assignToA2
				yield* TestClock.adjust("1 second")

				expect(yield* slotSetsSent(driver)).toHaveLength(1)
				expect(yield* stateOfLatest).toStrictEqual(Option.some("pending"))

				yield* TestClock.adjust("5 seconds")

				expect(yield* slotSetsSent(driver)).toHaveLength(2)

				yield* Ref.set(driver.progress, DriverProgress.Sent())
				yield* TestClock.adjust("5 seconds")

				expect(yield* slotSetsSent(driver)).toHaveLength(3)

				yield* printerReports(spooledPetg)
				yield* TestClock.adjust("2 seconds")

				expect(yield* stateOfLatest).toStrictEqual(Option.some("confirmed"))
			}),
		),
	)

	it.effect("shows Busy as a retry-safe failure once the retries run out", () =>
		withStudio(({ driver }) =>
			Effect.gen(function* () {
				yield* printerReports(blackPla)
				yield* Ref.set(driver.progress, DriverProgress.Failed({ failure: busy }))
				yield* assignToA2
				yield* TestClock.adjust("30 seconds")

				expect(yield* slotSetsSent(driver)).toHaveLength(4)
				expect(yield* failureOfLatest).toStrictEqual(Option.some(busy))
			}),
		),
	)

	it.effect("shows why when the spool cannot be named on the printer", () =>
		withStudio(({ driver }) =>
			Effect.gen(function* () {
				yield* TrayReadings.use((readings) =>
					readings.record(
						{ trays: [TrayReport.Empty({ slot: slotA2 })], vacated: [] },
						new Date(0),
					),
				)
				yield* assignToA2
				yield* TestClock.adjust("1 second")

				expect(yield* slotSetsSent(driver)).toStrictEqual([])
				expect(yield* failureOfLatest).toMatchObject(
					Option.some({
						kind: "BadRequest",
						message: "A2 holds no spool, so there is nothing to name on the printer",
						retry: "after-fix",
					}),
				)
			}),
		),
	)

	it.effect("sends nothing for a spool the listener matched from the printer's own report", () =>
		withStudio(({ driver, saved }) =>
			Effect.gen(function* () {
				yield* applyTrayReport({
					trays: [
						TrayReport.Filled({
							slot: slotA2,
							material: Option.some("PETG"),
							colourHex: Option.some("#0a2989"),
							presetId: Option.some(filament.studioId),
						}),
					],
					vacated: [],
				})
				yield* TestClock.adjust("30 seconds")

				expect(yield* Ref.get(saved)).toBeGreaterThan(0)
				expect(yield* Ref.get(driver.sent)).toStrictEqual([])
				expect(yield* latestJob).toStrictEqual(Option.none())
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
