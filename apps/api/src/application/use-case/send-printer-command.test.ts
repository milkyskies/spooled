import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer, Option, Ref } from "effect"
import { TestClock } from "effect/testing"
import { DriverFailed, type DriverFailure } from "../../domain/models/driver-failure"
import {
	blankReading,
	type NozzleFeed,
	noDetails,
	type PrinterDetails,
	type PrinterState,
} from "../../domain/models/live-printer-status"
import { PrinterFault } from "../../domain/models/printer-fault"
import { ListedPrinterSlot, SlotName } from "../../domain/models/printer-slot"
import { FilamentRepository } from "../../domain/repositories/filament-repository"
import { PrinterSlotRepository } from "../../domain/repositories/printer-slot-repository"
import { exampleFilament } from "../../domain/services/example-filament"
import type { FailureEntry } from "../../domain/services/failure-log"
import { IdGenerator } from "../../domain/services/id-generator"
import { PrinterCommands, PrinterCommandsLive } from "../../domain/services/printer-commands"
import {
	DriverProgress,
	type PrinterControl,
	PrinterControlOff,
} from "../../domain/services/printer-control"
import { PrinterMonitor, PrinterMonitorLive } from "../../domain/services/printer-monitor"
import { confirmPrinterCommand } from "./confirm-printer-command"
import { FailureLogDiscard, memoryFailureLog } from "./fake-failure-log"
import { type FakeDriver, fakePrinterControl, makeFakeDriver } from "./fake-printer-control"
import { getPrinterControl } from "./get-printer-control"
import {
	feedNotConfirmed,
	notThrough,
	notThroughFailure,
	sendFeedCommand,
	sendPrinterCommand,
} from "./send-printer-command"

const readingOf = (state: PrinterState, details: Partial<PrinterDetails> = {}) =>
	blankReading({
		connected: true,
		state,
		updatedAt: Option.none(),
		details: { ...noDetails, ...details },
	})

const ids = Layer.succeed(IdGenerator, { nextId: () => Effect.succeed("command-1") })

const unused = () => Effect.die("not used")

// The PETG in AMS slot ams1-2 is safe up to 260 °C at the nozzle.
const petg = exampleFilament({
	limits: Option.some({
		nozzleMinC: 220,
		nozzleMaxC: 260,
		bedMinC: 60,
		bedMaxC: 90,
		maxFlowMm3PerS: Option.none(),
		basis: "maker",
		source: "the spool's label",
	}),
})

const petgSlot = SlotName.make("ams1-2")

const slotsAndFilaments = Layer.mergeAll(
	Layer.succeed(PrinterSlotRepository, {
		findAll: () =>
			Effect.succeed([
				new ListedPrinterSlot({
					slot: petgSlot,
					spoolId: Option.none(),
					reportedMaterial: Option.some("PETG"),
					reportedColourHex: Option.none(),
					reportedPresetId: Option.none(),
					reportedAt: Option.some(new Date(0)),
					emptySince: Option.none(),
					assignment: "auto",
					candidateSpoolIds: [],
					createdAt: new Date(0),
					updatedAt: new Date(0),
					filamentKey: Option.some(petg.key),
				}),
			]),
		unload: unused,
		put: unused,
		save: unused,
	}),
	Layer.succeed(FilamentRepository, {
		findAll: () => Effect.succeed([petg]),
		findByKey: (key) => Effect.succeed(key === petg.key ? Option.some(petg) : Option.none()),
		findByStudioId: unused,
		insert: unused,
		update: unused,
	}),
)

const testLive = (
	control: Layer.Layer<PrinterControl>,
	log: Layer.Layer<never> = FailureLogDiscard,
) => Layer.mergeAll(control, PrinterCommandsLive, PrinterMonitorLive, ids, log, slotsAndFilaments)

const busy: DriverFailure = {
	kind: "Busy",
	message: "Another command is still running in Studio",
	retry: "safe",
	fix: "Wait a few seconds and send the command again",
}

const missingPause: DriverFailure = {
	kind: "ControlMissing",
	message: "Studio's Device page shows no Pause button",
	retry: "never",
	fix: "A Studio update moved or renamed this control.",
}

const printing = Effect.gen(function* () {
	const monitor = yield* PrinterMonitor

	yield* monitor.publish(readingOf("printing"))
})

const latest = Effect.gen(function* () {
	const commands = yield* PrinterCommands

	return yield* commands.latest
})

const withDriver = <A, E>(
	test: (
		driver: FakeDriver,
	) => Effect.Effect<
		A,
		E,
		| PrinterCommands
		| PrinterMonitor
		| IdGenerator
		| PrinterControl
		| PrinterSlotRepository
		| FilamentRepository
	>,
	refusal?: Effect.Effect<never, DriverFailed>,
	logged?: Ref.Ref<ReadonlyArray<FailureEntry>>,
) =>
	Effect.gen(function* () {
		const driver = yield* makeFakeDriver
		const log = logged === undefined ? FailureLogDiscard : memoryFailureLog(logged)

		return yield* test(driver).pipe(
			Effect.provide(testLive(fakePrinterControl(driver, refusal), log)),
		)
	})

describe("sending a printer command", () => {
	it.effect("stays pending after the driver sends it, until a report shows the pause", () =>
		withDriver((driver) =>
			Effect.gen(function* () {
				yield* printing

				const sent = yield* sendPrinterCommand({ kind: "pause" })

				expect(sent.state).toBe("pending")
				expect(yield* Ref.get(driver.sent)).toStrictEqual([{ kind: "pause" }])

				yield* Ref.set(driver.progress, DriverProgress.Sent())
				yield* TestClock.adjust("2 seconds")
				yield* confirmPrinterCommand(readingOf("printing"))

				expect(Option.map(yield* latest, ({ state }) => state)).toStrictEqual(
					Option.some("pending"),
				)

				yield* confirmPrinterCommand(readingOf("paused"))

				expect(Option.map(yield* latest, ({ state }) => state)).toStrictEqual(
					Option.some("confirmed"),
				)

				yield* TestClock.adjust("30 seconds")

				expect(Option.map(yield* latest, ({ state }) => state)).toStrictEqual(
					Option.some("confirmed"),
				)
			}),
		),
	)

	it.effect("fails after 20 seconds when no report shows the effect", () =>
		withDriver((driver) =>
			Effect.gen(function* () {
				yield* printing
				yield* sendPrinterCommand({ kind: "stop" })
				yield* Ref.set(driver.progress, DriverProgress.Sent())
				yield* TestClock.adjust("19 seconds")

				expect(Option.map(yield* latest, ({ state }) => state)).toStrictEqual(
					Option.some("pending"),
				)

				yield* TestClock.adjust("1 second")

				const command = yield* latest

				expect(Option.map(command, ({ state }) => state)).toStrictEqual(Option.some("failed"))
				expect(Option.flatMap(command, ({ error }) => error)).toStrictEqual(
					Option.some(notThroughFailure),
				)
				expect(notThroughFailure).toMatchObject({
					kind: "NotConfirmed",
					message: notThrough,
					retry: "safe",
				})
			}),
		),
	)

	it.effect(
		"fails at once with the driver's failure when Studio could not press the button, and logs it",
		() =>
			Effect.gen(function* () {
				const logged = yield* Ref.make<ReadonlyArray<FailureEntry>>([])

				yield* withDriver(
					(driver) =>
						Effect.gen(function* () {
							yield* printing
							yield* sendPrinterCommand({ kind: "pause" })
							yield* Ref.set(driver.progress, DriverProgress.Failed({ failure: missingPause }))
							yield* TestClock.adjust("1 second")

							expect(Option.flatMap(yield* latest, ({ error }) => error)).toStrictEqual(
								Option.some(missingPause),
							)
						}),
					undefined,
					logged,
				)

				expect(yield* Ref.get(logged)).toStrictEqual([
					{ source: "driver", context: { kind: "pause" }, failure: missingPause },
				])
			}),
	)

	it.effect("fails with the driver's reason when the driver refuses the command", () =>
		withDriver(
			() =>
				Effect.gen(function* () {
					yield* printing

					const sent = yield* sendPrinterCommand({ kind: "pause" })

					expect(sent.state).toBe("failed")
					expect(sent.error).toStrictEqual(Option.some(busy))

					const retried = yield* sendPrinterCommand({ kind: "pause" })

					expect(retried.state).toBe("failed")
				}),
			Effect.fail(new DriverFailed({ failure: busy })),
		),
	)

	it.effect("refuses a second command while the first one waits", () =>
		withDriver(() =>
			Effect.gen(function* () {
				yield* printing
				yield* sendPrinterCommand({ kind: "pause" })

				const error = yield* sendPrinterCommand({ kind: "stop" }).pipe(Effect.flip)

				expect(error._tag).toBe("PrinterCommandWaiting")
			}),
		),
	)

	it.effect("refuses a pause when the printer reports no running print", () =>
		withDriver((driver) =>
			Effect.gen(function* () {
				const monitor = yield* PrinterMonitor

				yield* monitor.publish(readingOf("idle"))

				const error = yield* sendPrinterCommand({ kind: "pause" }).pipe(Effect.flip)

				expect(error).toMatchObject({
					_tag: "PrinterCommandNotAllowed",
					reason: "The printer is not printing",
				})
				expect(yield* Ref.get(driver.sent)).toStrictEqual([])
			}),
		),
	)

	it.effect("changes nothing when a report shows the effect with no command sent", () =>
		withDriver(() =>
			Effect.gen(function* () {
				yield* confirmPrinterCommand(readingOf("paused"))

				expect(yield* latest).toStrictEqual(Option.none())
			}),
		),
	)

	it.effect("refuses every command when printer control is not set up", () =>
		Effect.gen(function* () {
			yield* printing

			const error = yield* sendPrinterCommand({ kind: "pause" }).pipe(Effect.flip)
			const status = yield* getPrinterControl

			expect(error._tag).toBe("PrinterControlNotSetUp")
			expect(error.message).toBe("Printer control is not set up")
			expect(status.setUp).toBe(false)
		}).pipe(Effect.provide(testLive(PrinterControlOff))),
	)
})

const feed = (nozzle: NozzleFeed["nozzle"], slot?: string): NozzleFeed => ({
	nozzle,
	slot: Option.map(Option.fromNullishOr(slot), SlotName.make),
})

const idleFeeding = (feeds: ReadonlyArray<NozzleFeed>, faults: ReadonlyArray<PrinterFault> = []) =>
	blankReading({
		connected: true,
		state: "idle",
		updatedAt: Option.none(),
		faults,
		details: { ...noDetails, feeds },
	})

const nothingLoaded = idleFeeding([feed("left-nozzle"), feed("right-nozzle")])

const publish = (reading: ReturnType<typeof idleFeeding>) =>
	Effect.gen(function* () {
		const monitor = yield* PrinterMonitor

		yield* monitor.publish(reading)
	})

const stateOfLatest = latest.pipe(Effect.map(Option.map(({ state }) => state)))

const jam = new PrinterFault({
	key: "0700800100020001",
	code: "0700-8001-0002-0001",
	text: Option.some("Failed to feed the filament"),
})

describe("loading and unloading a slot", () => {
	it.effect("sends the slot to the driver and stays pending until a nozzle reports it", () =>
		withDriver((driver) =>
			Effect.gen(function* () {
				yield* publish(nothingLoaded)

				const sent = yield* sendFeedCommand({ kind: "slot-load", slot: "A2" })

				expect(sent.state).toBe("pending")
				expect(sent.order).toStrictEqual({ kind: "slot-load", slot: "A2" })
				expect(yield* Ref.get(driver.sent)).toStrictEqual([{ kind: "slot-load", slot: "A2" }])

				yield* Ref.set(driver.progress, DriverProgress.Sent())
				yield* TestClock.adjust("2 minutes")
				yield* confirmPrinterCommand(nothingLoaded)

				expect(yield* stateOfLatest).toStrictEqual(Option.some("pending"))

				yield* confirmPrinterCommand(
					idleFeeding([feed("left-nozzle", "ams1-2"), feed("right-nozzle")]),
				)

				expect(yield* stateOfLatest).toStrictEqual(Option.some("confirmed"))
			}),
		),
	)

	it.effect("confirms an unload when no nozzle reports the slot any more", () =>
		withDriver((driver) =>
			Effect.gen(function* () {
				yield* publish(idleFeeding([feed("left-nozzle"), feed("right-nozzle", "external")]))
				yield* sendFeedCommand({ kind: "slot-unload", slot: "Ext" })
				yield* Ref.set(driver.progress, DriverProgress.Sent())
				yield* confirmPrinterCommand(nothingLoaded)

				expect(yield* stateOfLatest).toStrictEqual(Option.some("confirmed"))
			}),
		),
	)

	it.effect("fails after five minutes without a report, and says not to send it again", () =>
		withDriver((driver) =>
			Effect.gen(function* () {
				yield* publish(nothingLoaded)
				yield* sendFeedCommand({ kind: "slot-load", slot: "A1" })
				yield* Ref.set(driver.progress, DriverProgress.Sent())
				yield* TestClock.adjust("4 minutes")

				expect(yield* stateOfLatest).toStrictEqual(Option.some("pending"))

				yield* TestClock.adjust("1 minute")

				expect(Option.flatMap(yield* latest, ({ error }) => error)).toStrictEqual(
					Option.some(feedNotConfirmed),
				)
				expect(feedNotConfirmed).toMatchObject({ kind: "NotConfirmed", retry: "never" })
			}),
		),
	)

	it.effect("fails with the printer's words when it raises a fault while loading", () =>
		withDriver((driver) =>
			Effect.gen(function* () {
				const old = new PrinterFault({ key: "old", code: "0300-0001", text: Option.none() })

				yield* publish(idleFeeding([feed("left-nozzle"), feed("right-nozzle")], [old]))
				yield* sendFeedCommand({ kind: "slot-load", slot: "A3" })
				yield* Ref.set(driver.progress, DriverProgress.Sent())
				yield* TestClock.adjust("3 seconds")

				expect(yield* stateOfLatest).toStrictEqual(Option.some("pending"))

				yield* publish(idleFeeding([feed("left-nozzle"), feed("right-nozzle")], [old, jam]))
				yield* TestClock.adjust("1 second")

				expect(Option.flatMap(yield* latest, ({ error }) => error)).toStrictEqual(
					Option.some({
						kind: "PrinterRefused",
						message:
							"The printer reported a fault: 0700-8001-0002-0001 Failed to feed the filament",
						retry: "after-fix",
						fix: "Clear the fault on the printer's screen, then load or unload again",
						detail: { "0700-8001-0002-0001": "Failed to feed the filament" },
					}),
				)
			}),
		),
	)

	it.effect("refuses while a print runs, without asking the driver", () =>
		withDriver((driver) =>
			Effect.gen(function* () {
				yield* printing

				const error = yield* sendFeedCommand({ kind: "slot-load", slot: "A1" }).pipe(Effect.flip)

				expect(error).toMatchObject({ reason: "A print is running" })
				expect(yield* Ref.get(driver.sent)).toStrictEqual([])
			}),
		),
	)

	it.effect("refuses to load a slot that is already loaded", () =>
		withDriver(() =>
			Effect.gen(function* () {
				yield* publish(idleFeeding([feed("left-nozzle", "ams1-1")]))

				const error = yield* sendFeedCommand({ kind: "slot-load", slot: "A1" }).pipe(Effect.flip)

				expect(error).toMatchObject({ reason: "A1 is already loaded" })
			}),
		),
	)

	it.effect("refuses to unload before the printer said which slot is loaded", () =>
		withDriver(() =>
			Effect.gen(function* () {
				yield* publish(idleFeeding([]))

				const unknown = yield* sendFeedCommand({ kind: "slot-unload", slot: "A1" }).pipe(
					Effect.flip,
				)

				yield* publish(nothingLoaded)

				const notLoaded = yield* sendFeedCommand({ kind: "slot-unload", slot: "A1" }).pipe(
					Effect.flip,
				)

				expect(unknown).toMatchObject({ reason: "The printer has not said which slot is loaded" })
				expect(notLoaded).toMatchObject({ reason: "A1 is not loaded" })
			}),
		),
	)

	it.effect("refuses a load while a pause waits", () =>
		withDriver(() =>
			Effect.gen(function* () {
				yield* printing
				yield* sendPrinterCommand({ kind: "pause" })
				yield* publish(nothingLoaded)

				const error = yield* sendFeedCommand({ kind: "slot-load", slot: "A1" }).pipe(Effect.flip)

				expect(error._tag).toBe("PrinterCommandWaiting")
			}),
		),
	)
})

const reasonOf = <A, R>(
	effect: Effect.Effect<A, { readonly _tag: string; readonly message: string }, R>,
) =>
	effect.pipe(
		Effect.flip,
		Effect.map((error) => error.message),
	)

const idleNozzles = {
	leftNozzle: Option.some({ current: 25, target: Option.some(0) }),
	rightNozzle: Option.some({ current: 25, target: Option.some(0) }),
	bed: Option.some({ current: 25, target: Option.some(0) }),
	chamber: Option.some({ current: 25, target: Option.some(0) }),
	feeds: [
		{ nozzle: "left-nozzle" as const, slot: Option.some(petgSlot) },
		{ nozzle: "right-nozzle" as const, slot: Option.none() },
	],
}

describe("speed, temperatures and fans", () => {
	it.effect("confirms a speed once the report shows that level, and only during a print", () =>
		withDriver((driver) =>
			Effect.gen(function* () {
				yield* publish(readingOf("idle"))

				expect(yield* reasonOf(sendPrinterCommand({ kind: "speed", level: "sport" }))).toBe(
					"The speed can only change while a print is running",
				)

				yield* publish(readingOf("printing", { speed: Option.some("standard") }))
				yield* sendPrinterCommand({ kind: "speed", level: "sport" })
				yield* Ref.set(driver.progress, DriverProgress.Sent())
				yield* confirmPrinterCommand(readingOf("printing", { speed: Option.some("standard") }))

				expect(yield* stateOfLatest).toStrictEqual(Option.some("pending"))

				yield* confirmPrinterCommand(readingOf("printing", { speed: Option.some("sport") }))

				expect(yield* stateOfLatest).toStrictEqual(Option.some("confirmed"))
				expect(yield* Ref.get(driver.sent)).toStrictEqual([{ kind: "speed", level: "sport" }])
			}),
		),
	)

	it.effect(
		"refuses a temperature during a print, above the printer's limit, or above the filament's maximum",
		() =>
			withDriver((driver) =>
				Effect.gen(function* () {
					yield* publish(readingOf("printing", idleNozzles))

					expect(
						yield* reasonOf(
							sendPrinterCommand({ kind: "temperature", heater: "bed", targetC: 60 }),
						),
					).toBe("Change the temperature in the slicer, or stop the print")

					yield* publish(readingOf("idle", idleNozzles))

					expect(
						yield* reasonOf(
							sendPrinterCommand({ kind: "temperature", heater: "chamber", targetC: 70 }),
						),
					).toBe("The chamber goes up to 65 °C on this printer")
					expect(
						yield* reasonOf(
							sendPrinterCommand({ kind: "temperature", heater: "left-nozzle", targetC: 280 }),
						),
					).toBe(`${petg.name} in the left nozzle is safe up to 260 °C, below 280 °C`)
					expect(yield* Ref.get(driver.sent)).toStrictEqual([])

					yield* sendPrinterCommand({ kind: "temperature", heater: "right-nozzle", targetC: 280 })

					expect(yield* Ref.get(driver.sent)).toStrictEqual([
						{ kind: "temperature", heater: "right-nozzle", targetC: 280 },
					])
				}),
			),
	)

	it.effect("confirms a temperature once the heater reports that target", () =>
		withDriver(() =>
			Effect.gen(function* () {
				yield* publish(readingOf("idle", idleNozzles))
				yield* sendPrinterCommand({ kind: "temperature", heater: "left-nozzle", targetC: 240 })
				yield* confirmPrinterCommand(
					readingOf("idle", {
						...idleNozzles,
						leftNozzle: Option.some({ current: 30, target: Option.some(240) }),
					}),
				)

				expect(yield* stateOfLatest).toStrictEqual(Option.some("confirmed"))
			}),
		),
	)

	it.effect(
		"confirms a fan within one of the printer's fan levels, and refuses a fan it does not list",
		() =>
			withDriver(() =>
				Effect.gen(function* () {
					const fans = (percent: number) => [{ id: "part" as const, name: "Part cooling", percent }]

					yield* publish(readingOf("printing", { fans: fans(20) }))

					expect(
						yield* reasonOf(sendPrinterCommand({ kind: "fan", fan: "exhaust", percent: 50 })),
					).toBe("The printer does not list its exhaust fan")

					yield* sendPrinterCommand({ kind: "fan", fan: "part", percent: 50 })
					yield* confirmPrinterCommand(readingOf("printing", { fans: fans(40) }))

					expect(yield* stateOfLatest).toStrictEqual(Option.some("pending"))

					yield* confirmPrinterCommand(readingOf("printing", { fans: fans(47) }))

					expect(yield* stateOfLatest).toStrictEqual(Option.some("confirmed"))
				}),
			),
	)
})
