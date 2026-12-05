import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer, Option, Ref } from "effect"
import { TestClock } from "effect/testing"
import type { DriverFailure } from "../../domain/models/driver-failure"
import {
	blankReading,
	PrinterReading,
	type PrinterState,
} from "../../domain/models/live-printer-status"
import { SlotName } from "../../domain/models/printer-slot"
import { QueueEntryId } from "../../domain/models/queue-entry"
import { SlotLine } from "../../domain/models/slot-line"
import { FilamentKey, Grams, Name, PositiveGrams } from "../../domain/models/values"
import { PlateClearanceRepository } from "../../domain/repositories/plate-clearance-repository"
import { FileLinks } from "../../domain/services/file-links"
import { IdGenerator } from "../../domain/services/id-generator"
import type { RunToStart } from "../../domain/services/print-start-checks"
import { PrintStarts, PrintStartsInMemory } from "../../domain/services/print-starts"
import { DriverProgress, PrinterControl } from "../../domain/services/printer-control"
import { PrinterMonitor, PrinterMonitorLive } from "../../domain/services/printer-monitor"
import { signedFileLinks } from "../../infrastructure/files/signed-file-links"
import { confirmPrintStart } from "./confirm-print-start"
import { FailureLogDiscard } from "./fake-failure-log"
import { type FakeDriver, fakePrinterControl, makeFakeDriver } from "./fake-printer-control"
import { makePlateClearance } from "./in-memory-plate-clearance"
import { didNotStart, slotsDiffer, startPrint } from "./start-print"

const plateName = "hook coupon plate"

const entryId = QueueEntryId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10")

const whitePetg = {
	slot: SlotName.make("ams1-2"),
	filamentKey: FilamentKey.make("white-petg"),
	filamentName: Name.make("White PETG"),
	neededGrams: PositiveGrams.make(12),
}

const run: RunToStart = {
	queueEntryId: entryId,
	status: "queued",
	plateName: Option.some(plateName),
	printAnyway: false,
	modelChanged: false,
	slotLines: [SlotLine.cases.Enough.make({ ...whitePetg, leftGrams: Grams.make(800) })],
	expected: [
		{
			name: "White PETG",
			material: "PETG",
			colourHex: Option.some("#FFFFFF"),
			slot: SlotName.make("ams1-2"),
		},
	],
	file: Option.some({ id: "0f3c2a1e-5b6d-4c7e-8f90-1a2b3c4d5e6f", plate: 1 }),
}

const readingOf = (state: PrinterState, plate: Option.Option<string> = Option.none()) =>
	new PrinterReading({
		...blankReading({ connected: true, state, updatedAt: Option.none() }),
		plate,
	})

const ids = Layer.succeed(IdGenerator, { nextId: () => Effect.succeed("start-1") })

const links = Layer.succeed(
	FileLinks,
	signedFileLinks(Option.some("http://ceres:3000"), new Uint8Array(32)),
)

type Services = PrinterControl | PrintStarts | PrinterMonitor | IdGenerator | FileLinks

const withDriver = <A, E>(
	test: (driver: FakeDriver) => Effect.Effect<A, E, Services | PlateClearanceRepository>,
) =>
	Effect.gen(function* () {
		const driver = yield* makeFakeDriver
		const clearance = yield* makePlateClearance

		return yield* test(driver).pipe(
			Effect.provide(
				Layer.mergeAll(
					fakePrinterControl(driver),
					PrintStartsInMemory,
					PrinterMonitorLive,
					ids,
					links,
					clearance.live,
					FailureLogDiscard,
				),
			),
		)
	})

// What the latest start held each time a print-send reached the driver.
const withSendWatched = <A, E>(
	test: (
		driver: FakeDriver,
		atSend: Ref.Ref<ReadonlyArray<Option.Option<Date>>>,
	) => Effect.Effect<A, E, Services | PlateClearanceRepository>,
) =>
	Effect.gen(function* () {
		const driver = yield* makeFakeDriver
		const clearance = yield* makePlateClearance
		const atSend = yield* Ref.make<ReadonlyArray<Option.Option<Date>>>([])
		const watched = Layer.effect(
			PrinterControl,
			Effect.gen(function* () {
				const control = yield* PrinterControl
				const starts = yield* PrintStarts

				return PrinterControl.of({
					...control,
					send: (command) =>
						(command.kind === "print-send"
							? starts.latest.pipe(
									Effect.orDie,
									Effect.flatMap((start) =>
										Ref.update(atSend, (seen) => [
											...seen,
											Option.flatMap(start, ({ sentAt }) => sentAt),
										]),
									),
								)
							: Effect.void
						).pipe(Effect.andThen(control.send(command))),
				})
			}),
		).pipe(Layer.provide(fakePrinterControl(driver)))

		return yield* test(driver, atSend).pipe(
			Effect.provide(
				watched.pipe(
					Layer.provideMerge(
						Layer.mergeAll(
							PrintStartsInMemory,
							PrinterMonitorLive,
							ids,
							links,
							clearance.live,
							FailureLogDiscard,
						),
					),
				),
			),
		)
	})

const setPlate = (state: "cleared" | "not_cleared") =>
	Effect.gen(function* () {
		const clearances = yield* PlateClearanceRepository

		yield* clearances.record({
			state,
			clearedBy: state === "cleared" ? Option.some({ kind: "owner" }) : Option.none(),
			at: new Date(0),
			sender: "web",
		})
	})

const ready = Effect.gen(function* () {
	const monitor = yield* PrinterMonitor

	yield* monitor.publish(readingOf("finished"))
	yield* setPlate("cleared")
})

const latest = Effect.gen(function* () {
	const starts = yield* PrintStarts

	return yield* starts.latest
})

const stateOfLatest = latest.pipe(Effect.map(Option.map(({ state }) => state)))

const prepared = (mapping: ReadonlyArray<{ filament: string; colourHex: string; slot: string }>) =>
	DriverProgress.Prepared({
		prepareId: "prep-1",
		mapping: mapping.map((row) => ({ ...row, colourHex: Option.some(row.colourHex) })),
	})

const notOnTalos: DriverFailure = {
	kind: "PrinterRefused",
	message: "Studio's Send print job dialog does not show the printer talos",
	retry: "after-fix",
	fix: "Pick talos in Studio, then prepare the print again",
}

const kinds = (driver: FakeDriver) =>
	Ref.get(driver.sent).pipe(Effect.map((sent) => sent.map(({ kind }) => kind)))

describe("starting a print", () => {
	it.effect("is refused while the plate is not cleared, and nothing reaches the driver", () =>
		withDriver((driver) =>
			Effect.gen(function* () {
				const monitor = yield* PrinterMonitor

				yield* monitor.publish(readingOf("idle"))
				yield* setPlate("not_cleared")

				const error = yield* startPrint(run).pipe(Effect.flip)

				expect(error).toMatchObject({
					_tag: "PrintStartRefused",
					reason: "The plate is not cleared",
				})
				expect(yield* Ref.get(driver.sent)).toStrictEqual([])
			}),
		),
	)

	it.effect("is refused when the printer's last print started after the plate was cleared", () =>
		withDriver((driver) =>
			Effect.gen(function* () {
				const monitor = yield* PrinterMonitor

				yield* setPlate("cleared")
				yield* monitor.publish(
					new PrinterReading({
						...readingOf("finished"),
						startedAt: Option.some(new Date(60_000)),
					}),
				)

				const error = yield* startPrint(run).pipe(Effect.flip)

				expect(error).toMatchObject({ reason: "The plate is not cleared" })
				expect(yield* Ref.get(driver.sent)).toStrictEqual([])
			}),
		),
	)

	it.effect("is refused while the printer prints", () =>
		withDriver((driver) =>
			Effect.gen(function* () {
				const monitor = yield* PrinterMonitor

				yield* setPlate("cleared")
				yield* monitor.publish(readingOf("printing", Option.some("other plate")))

				const error = yield* startPrint(run).pipe(Effect.flip)

				expect(error).toMatchObject({ reason: expect.stringMatching(/^Printer busy/) })
				expect(yield* Ref.get(driver.sent)).toStrictEqual([])
			}),
		),
	)

	it.effect("is refused when spooled keeps no sliced file for the plate", () =>
		withDriver((driver) =>
			Effect.gen(function* () {
				yield* ready

				const error = yield* startPrint({ ...run, file: Option.none() }).pipe(Effect.flip)

				expect(error).toMatchObject({ reason: "spooled has no file for this plate" })
				expect(yield* Ref.get(driver.sent)).toStrictEqual([])
			}),
		),
	)

	it.effect("is refused when no slot holds a filament of the plate", () =>
		withDriver((driver) =>
			Effect.gen(function* () {
				yield* ready

				const error = yield* startPrint({
					...run,
					slotLines: [
						SlotLine.cases.NoSlot.make({
							filamentKey: whitePetg.filamentKey,
							filamentName: whitePetg.filamentName,
							neededGrams: whitePetg.neededGrams,
						}),
					],
				}).pipe(Effect.flip)

				expect(error).toMatchObject({
					reason: "The slots are not ready: White PETG: no slot holds it, 12 g needed",
				})
				expect(yield* Ref.get(driver.sent)).toStrictEqual([])
			}),
		),
	)

	it.effect("cancels Studio's dialog and names each mismatch when the slots differ", () =>
		withDriver((driver) =>
			Effect.gen(function* () {
				yield* ready
				yield* Ref.set(
					driver.prepared,
					prepared([{ filament: "Bambu PETG HF", colourHex: "#FFFFFF", slot: "A3" }]),
				)
				yield* Ref.set(driver.progress, DriverProgress.Sent())
				yield* startPrint(run)
				yield* TestClock.adjust("3 seconds")

				const start = yield* latest

				expect(Option.map(start, ({ state }) => state)).toStrictEqual(Option.some("failed"))
				expect(Option.flatMap(start, ({ error }) => error)).toMatchObject(
					Option.some({ kind: "SlotsDiffer", message: slotsDiffer, retry: "after-fix" }),
				)
				expect(Option.map(start, ({ mismatches }) => mismatches)).toStrictEqual(
					Option.some(["White PETG comes from A3 in Studio, but spooled expects A2"]),
				)
				expect(yield* kinds(driver)).toStrictEqual(["print-prepare", "print-cancel"])
			}),
		),
	)

	it.effect("presses Send when the slots agree and is started once a report shows the plate", () =>
		withDriver((driver) =>
			Effect.gen(function* () {
				yield* ready
				yield* Ref.set(
					driver.prepared,
					prepared([{ filament: "Bambu PETG HF", colourHex: "#ffffff", slot: "A2" }]),
				)
				yield* Ref.set(driver.progress, DriverProgress.Sent())

				const start = yield* startPrint(run)

				expect(start.state).toBe("preparing")

				yield* TestClock.adjust("3 seconds")

				expect(yield* stateOfLatest).toStrictEqual(Option.some("starting"))

				const sent = yield* Ref.get(driver.sent)

				expect(sent[0]).toMatchObject({ kind: "print-prepare", plate: 1 })
				expect(sent[0]?.kind === "print-prepare" && sent[0].fileUrl).toMatch(
					/^http:\/\/ceres:3000\/api\/print-files\/0f3c2a1e-5b6d-4c7e-8f90-1a2b3c4d5e6f\/hook_coupon_plate\.3mf\?expires=\d+&signature=[0-9a-f]{64}$/u,
				)
				expect(sent[1]).toStrictEqual({ kind: "print-send", prepareId: "prep-1" })

				yield* confirmPrintStart(readingOf("printing", Option.some("other plate")))

				expect(yield* stateOfLatest).toStrictEqual(Option.some("starting"))

				yield* confirmPrintStart(readingOf("printing", Option.some(plateName)))

				expect(yield* stateOfLatest).toStrictEqual(Option.some("started"))

				yield* TestClock.adjust("2 minutes")

				expect(yield* stateOfLatest).toStrictEqual(Option.some("started"))
			}),
		),
	)

	it.effect(
		'fails with "The printer did not start" when no report shows it within 60 seconds',
		() =>
			withDriver((driver) =>
				Effect.gen(function* () {
					yield* ready
					yield* Ref.set(
						driver.prepared,
						prepared([{ filament: "PETG", colourHex: "#FFFFFF", slot: "A2" }]),
					)
					yield* Ref.set(driver.progress, DriverProgress.Sent())
					yield* startPrint(run)
					yield* TestClock.adjust("1 second")

					expect(yield* stateOfLatest).toStrictEqual(Option.some("starting"))

					yield* TestClock.adjust("58 seconds")

					expect(yield* stateOfLatest).toStrictEqual(Option.some("starting"))

					yield* TestClock.adjust("1 second")

					const start = yield* latest

					expect(Option.map(start, ({ state }) => state)).toStrictEqual(Option.some("failed"))
					expect(Option.flatMap(start, ({ error }) => error)).toStrictEqual(
						Option.some({
							kind: "NotConfirmed",
							message: didNotStart,
							retry: "never",
							fix: "The job may have reached the printer. Read the printer's state in spooled before starting the run again",
						}),
					)
				}),
			),
	)

	it.effect("fails with the driver's reason when Studio cannot open the print", () =>
		withDriver((driver) =>
			Effect.gen(function* () {
				yield* ready
				yield* Ref.set(driver.prepared, DriverProgress.Failed({ failure: notOnTalos }))
				yield* startPrint(run)
				yield* TestClock.adjust("2 seconds")

				expect(Option.flatMap(yield* latest, ({ error }) => error)).toStrictEqual(
					Option.some(notOnTalos),
				)
				expect(yield* kinds(driver)).toStrictEqual(["print-prepare"])
			}),
		),
	)

	it.effect("refuses a second start while the first is in progress", () =>
		withDriver(() =>
			Effect.gen(function* () {
				yield* ready
				yield* startPrint(run)

				const error = yield* startPrint(run).pipe(Effect.flip)

				expect(error).toMatchObject({ reason: "A start is already in progress" })
			}),
		),
	)

	it.effect("records when it pressed Send before the print-send reaches the driver", () =>
		withSendWatched((driver, atSend) =>
			Effect.gen(function* () {
				yield* ready
				yield* Ref.set(
					driver.prepared,
					prepared([{ filament: "PETG", colourHex: "#FFFFFF", slot: "A2" }]),
				)
				yield* Ref.set(driver.progress, DriverProgress.Sent())
				yield* TestClock.adjust("10 seconds")
				yield* startPrint(run)
				yield* TestClock.adjust("3 seconds")

				const seen = yield* Ref.get(atSend)

				expect(seen).toHaveLength(1)
				expect(Option.isSome(seen[0] ?? Option.none())).toBe(true)
				expect(Option.flatMap(yield* latest, ({ sentAt }) => sentAt)).toStrictEqual(
					seen[0] ?? Option.none(),
				)
			}),
		),
	)

	it.effect("records no Send when Studio cannot open the print", () =>
		withDriver((driver) =>
			Effect.gen(function* () {
				yield* ready
				yield* Ref.set(driver.prepared, DriverProgress.Failed({ failure: notOnTalos }))
				yield* startPrint(run)
				yield* TestClock.adjust("2 seconds")

				expect(Option.flatMap(yield* latest, ({ sentAt }) => sentAt)).toStrictEqual(Option.none())
			}),
		),
	)
})
