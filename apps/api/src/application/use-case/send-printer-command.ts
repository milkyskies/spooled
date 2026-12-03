import { DateTime, Effect, Option, Schedule, Schema } from "effect"
import {
	PrinterCommand,
	PrinterCommandNotAllowed,
	PrinterCommandWaiting,
	PrinterControlNotSetUp,
	type PrinterOrder,
} from "../../domain/models/printer-command"
import { IdGenerator } from "../../domain/services/id-generator"
import { refusalOf } from "../../domain/services/printer-command-effect"
import { PrinterCommands } from "../../domain/services/printer-commands"
import { PrinterControl } from "../../domain/services/printer-control"
import { PrinterMonitor } from "../../domain/services/printer-monitor"

export const SetChamberLightInput = Schema.Struct({
	on: Schema.Boolean.annotate({ description: "True to switch the chamber light on." }),
})
export type SetChamberLightInput = typeof SetChamberLightInput.Type

// A command that no report confirms in this time is given up, so the owner can try again.
export const commandWindow = "20 seconds"

export const notThrough = "Studio didn't get the command through"

const driverPoll = "1 second"

const fail = (id: string, reason: string) =>
	Effect.gen(function* () {
		const commands = yield* PrinterCommands
		const settledAt = yield* DateTime.nowAsDate

		return yield* commands.settle(
			id,
			(pending) =>
				new PrinterCommand({
					...pending,
					state: "failed",
					reason: Option.some(reason),
					settledAt: Option.some(settledAt),
				}),
		)
	})

// The driver's answer can only fail a command. A command the driver sent still waits for the printer's report. A check that cannot reach the driver is tried again, since the report may still come.
const followDriver = (driverId: string, commandId: string) =>
	Effect.gen(function* () {
		const control = yield* PrinterControl
		const progress = yield* control.progress(driverId).pipe(
			Effect.retry(Schedule.spaced(driverPoll)),
			Effect.repeat({
				schedule: Schedule.spaced(driverPoll),
				while: (reached) => reached._tag === "Running",
			}),
		)

		if (progress._tag === "Failed") yield* fail(commandId, progress.reason)
	}).pipe(Effect.timeoutOption(commandWindow), Effect.asVoid)

const expire = (commandId: string) =>
	Effect.sleep(commandWindow).pipe(Effect.andThen(fail(commandId, notThrough)))

export const sendPrinterCommand = (order: PrinterOrder) =>
	Effect.gen(function* () {
		const control = yield* PrinterControl
		const commands = yield* PrinterCommands
		const monitor = yield* PrinterMonitor
		const ids = yield* IdGenerator

		if (!control.setUp) return yield* new PrinterControlNotSetUp()

		const refusal = refusalOf(order, yield* monitor.latest)

		if (Option.isSome(refusal)) {
			return yield* new PrinterCommandNotAllowed({ reason: refusal.value })
		}

		const command = new PrinterCommand({
			id: yield* ids.nextId(),
			kind: order.kind,
			lightOn: order.kind === "light" ? Option.some(order.on) : Option.none(),
			state: "pending",
			reason: Option.none(),
			requestedAt: yield* DateTime.nowAsDate,
			settledAt: Option.none(),
		})

		if (!(yield* commands.begin(command))) return yield* new PrinterCommandWaiting()

		const sent = yield* control.send(order).pipe(Effect.result)

		if (sent._tag === "Failure") {
			const failed = yield* fail(command.id, sent.failure.reason)

			return Option.getOrElse(failed, () => command)
		}

		yield* Effect.forkDetach(followDriver(sent.success, command.id))
		yield* Effect.forkDetach(expire(command.id))

		return command
	}).pipe(Effect.withSpan("sendPrinterCommand"))
