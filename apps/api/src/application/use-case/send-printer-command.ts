import { DateTime, type Duration, Effect, Option, Schedule } from "effect"
import { type DriverFailure, notConfirmed } from "../../domain/models/driver-failure"
import {
	type ButtonKind,
	PrinterCommand,
	PrinterCommandNotAllowed,
	PrinterCommandWaiting,
	PrinterControlNotSetUp,
	type PrinterOrder,
} from "../../domain/models/printer-command"
import { IdGenerator } from "../../domain/services/id-generator"
import { refusalOf } from "../../domain/services/printer-command-effect"
import { PrinterCommands } from "../../domain/services/printer-commands"
import { type DriverCommand, PrinterControl } from "../../domain/services/printer-control"
import { PrinterMonitor } from "../../domain/services/printer-monitor"
import { recordDriverFailure } from "./failure-log"

// A command that no report confirms in this time is given up, so the owner can try again.
export const commandWindow = "20 seconds"

export const notThrough = "Studio didn't get the command through"

// Pause, resume and stop do nothing twice: a second pause of a paused print is refused before it reaches Studio.
export const notThroughFailure = notConfirmed(
	notThrough,
	"safe",
	"Look at the printer card; if the printer still shows the old state, send the command again",
).failure

const driverPoll = "1 second"

const fail = (id: string, command: DriverCommand, failure: DriverFailure) =>
	Effect.gen(function* () {
		const commands = yield* PrinterCommands
		const settledAt = yield* DateTime.nowAsDate
		const settled = yield* commands.settle(
			id,
			(pending) =>
				new PrinterCommand({
					...pending,
					state: "failed",
					error: Option.some(failure),
					settledAt: Option.some(settledAt),
				}),
		)

		if (Option.isSome(settled)) yield* recordDriverFailure(command, failure)

		return settled
	})

// The driver's answer can only fail a command. A command the driver sent still waits for the printer's report. A check that cannot reach the driver is tried again, since the report may still come.
const followDriver = (driverId: string, commandId: string, command: DriverCommand) =>
	Effect.gen(function* () {
		const control = yield* PrinterControl
		const progress = yield* control.progress(driverId).pipe(
			Effect.retry(Schedule.spaced(driverPoll)),
			Effect.repeat({
				schedule: Schedule.spaced(driverPoll),
				while: (reached) => reached._tag === "Running",
			}),
		)

		if (progress._tag === "Failed") yield* fail(commandId, command, progress.failure)
	}).pipe(Effect.asVoid)

const expire = (commandId: string, command: DriverCommand, window: Duration.Input) =>
	Effect.sleep(window).pipe(Effect.andThen(fail(commandId, command, notThroughFailure)))

// The driver command carries what the printer's report cannot, such as the plate's objects a skip picks from.
export const sendToPrinter = (
	order: PrinterOrder,
	toDriver: DriverCommand,
	window: Duration.Input = commandWindow,
) =>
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
			objectIds: order.kind === "skip-objects" ? order.objectIds : [],
			state: "pending",
			error: Option.none(),
			requestedAt: yield* DateTime.nowAsDate,
			settledAt: Option.none(),
		})

		if (!(yield* commands.begin(command))) return yield* new PrinterCommandWaiting()

		const sent = yield* control.send(toDriver).pipe(Effect.result)

		if (sent._tag === "Failure") {
			const failed = yield* fail(command.id, toDriver, sent.failure.failure)

			return Option.getOrElse(failed, () => command)
		}

		yield* Effect.forkDetach(
			followDriver(sent.success, command.id, toDriver).pipe(Effect.timeoutOption(window)),
		)
		yield* Effect.forkDetach(expire(command.id, toDriver, window))

		return command
	}).pipe(Effect.withSpan("sendToPrinter", { attributes: { "command.kind": order.kind } }))

export const sendPrinterCommand = (order: { readonly kind: ButtonKind }) =>
	sendToPrinter(order, order).pipe(Effect.withSpan("sendPrinterCommand"))
