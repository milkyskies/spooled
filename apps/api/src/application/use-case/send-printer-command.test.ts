import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer, Option, Ref } from "effect"
import { TestClock } from "effect/testing"
import { blankReading, type PrinterState } from "../../domain/models/live-printer-status"
import { IdGenerator } from "../../domain/services/id-generator"
import { PrinterCommands, PrinterCommandsLive } from "../../domain/services/printer-commands"
import {
	ControlRefused,
	DriverProgress,
	type PrinterControl,
	PrinterControlOff,
} from "../../domain/services/printer-control"
import { PrinterMonitor, PrinterMonitorLive } from "../../domain/services/printer-monitor"
import { confirmPrinterCommand } from "./confirm-printer-command"
import { type FakeDriver, fakePrinterControl, makeFakeDriver } from "./fake-printer-control"
import { getPrinterControl } from "./get-printer-control"
import { notThrough, sendPrinterCommand } from "./send-printer-command"

const readingOf = (state: PrinterState, chamberLight: Option.Option<boolean> = Option.none()) => {
	const blank = blankReading({ connected: true, state, updatedAt: Option.none() })

	return blankReading({
		connected: true,
		state,
		updatedAt: Option.none(),
		details: { ...blank, chamberLight },
	})
}

const ids = Layer.succeed(IdGenerator, { nextId: () => Effect.succeed("command-1") })

const testLive = (control: Layer.Layer<PrinterControl>) =>
	Layer.mergeAll(control, PrinterCommandsLive, PrinterMonitorLive, ids)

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
	) => Effect.Effect<A, E, PrinterCommands | PrinterMonitor | IdGenerator | PrinterControl>,
	refusal?: Effect.Effect<never, ControlRefused>,
) =>
	Effect.gen(function* () {
		const driver = yield* makeFakeDriver

		return yield* test(driver).pipe(Effect.provide(testLive(fakePrinterControl(driver, refusal))))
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

	it.effect("confirms the light only when the report shows the mode asked for", () =>
		withDriver(() =>
			Effect.gen(function* () {
				yield* printing
				yield* sendPrinterCommand({ kind: "light", on: false })
				yield* confirmPrinterCommand(readingOf("printing", Option.some(true)))

				expect(Option.map(yield* latest, ({ state }) => state)).toStrictEqual(
					Option.some("pending"),
				)

				yield* confirmPrinterCommand(readingOf("printing", Option.some(false)))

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
				expect(Option.flatMap(command, ({ reason }) => reason)).toStrictEqual(
					Option.some(notThrough),
				)
			}),
		),
	)

	it.effect("fails at once with the driver's reason when Studio could not press the button", () =>
		withDriver((driver) =>
			Effect.gen(function* () {
				yield* printing
				yield* sendPrinterCommand({ kind: "pause" })
				yield* Ref.set(driver.progress, DriverProgress.Failed({ reason: "Pause was not found" }))
				yield* TestClock.adjust("1 second")

				expect(Option.flatMap(yield* latest, ({ reason }) => reason)).toStrictEqual(
					Option.some("Pause was not found"),
				)
			}),
		),
	)

	it.effect("fails with the driver's reason when the driver refuses the command", () =>
		withDriver(
			() =>
				Effect.gen(function* () {
					yield* printing

					const sent = yield* sendPrinterCommand({ kind: "pause" })

					expect(sent.state).toBe("failed")
					expect(sent.reason).toStrictEqual(Option.some("Studio is busy with another command"))

					const retried = yield* sendPrinterCommand({ kind: "pause" })

					expect(retried.state).toBe("failed")
				}),
			Effect.fail(new ControlRefused({ reason: "Studio is busy with another command" })),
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
