import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer, Option, Ref } from "effect"
import { TestClock } from "effect/testing"
import { DriverFailed, type DriverFailure } from "../../domain/models/driver-failure"
import { blankReading, type PrinterState } from "../../domain/models/live-printer-status"
import type { DriverFailureLog } from "../../domain/services/driver-failure-log"
import { IdGenerator } from "../../domain/services/id-generator"
import { PrinterCommands, PrinterCommandsLive } from "../../domain/services/printer-commands"
import {
	DriverProgress,
	type PrinterControl,
	PrinterControlOff,
} from "../../domain/services/printer-control"
import { PrinterMonitor, PrinterMonitorLive } from "../../domain/services/printer-monitor"
import { confirmPrinterCommand } from "./confirm-printer-command"
import {
	DriverFailureLogDiscard,
	type LoggedFailure,
	memoryDriverFailureLog,
} from "./fake-driver-failure-log"
import { type FakeDriver, fakePrinterControl, makeFakeDriver } from "./fake-printer-control"
import { getPrinterControl } from "./get-printer-control"
import { notThrough, notThroughFailure, sendPrinterCommand } from "./send-printer-command"

const readingOf = (state: PrinterState) =>
	blankReading({ connected: true, state, updatedAt: Option.none() })

const ids = Layer.succeed(IdGenerator, { nextId: () => Effect.succeed("command-1") })

const testLive = (
	control: Layer.Layer<PrinterControl>,
	log: Layer.Layer<DriverFailureLog> = DriverFailureLogDiscard,
) => Layer.mergeAll(control, PrinterCommandsLive, PrinterMonitorLive, ids, log)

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
		PrinterCommands | PrinterMonitor | IdGenerator | PrinterControl | DriverFailureLog
	>,
	refusal?: Effect.Effect<never, DriverFailed>,
	logged?: Ref.Ref<ReadonlyArray<LoggedFailure>>,
) =>
	Effect.gen(function* () {
		const driver = yield* makeFakeDriver
		const log = logged === undefined ? DriverFailureLogDiscard : memoryDriverFailureLog(logged)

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
				const logged = yield* Ref.make<ReadonlyArray<LoggedFailure>>([])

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
					{ command: { kind: "pause" }, failure: missingPause },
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
