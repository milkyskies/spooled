import { DateTime, Effect, Option, Schedule } from "effect"
import { type DriverFailure, notConfirmed } from "../../domain/models/driver-failure"
import {
	PrinterCommand,
	PrinterCommandNotAllowed,
	PrinterCommandWaiting,
	PrinterControlNotSetUp,
	type PrinterOrder,
} from "../../domain/models/printer-command"
import { DriverFailureLog } from "../../domain/services/driver-failure-log"
import { IdGenerator } from "../../domain/services/id-generator"
import { refusalOf } from "../../domain/services/printer-command-effect"
import { PrinterCommands } from "../../domain/services/printer-commands"
import { PrinterControl } from "../../domain/services/printer-control"
import { PrinterMonitor } from "../../domain/services/printer-monitor"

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

const fail = (id: string, order: PrinterOrder, failure: DriverFailure) =>
	Effect.gen(function* () {
		const commands = yield* PrinterCommands
		const log = yield* DriverFailureLog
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

		if (Option.isSome(settled)) yield* log.record(order, failure)

		return settled
	})

// The driver's answer can only fail a command. A command the driver sent still waits for the printer's report. A check that cannot reach the driver is tried again, since the report may still come.
const followDriver = (driverId: string, commandId: string, order: PrinterOrder) =>
	Effect.gen(function* () {
		const control = yield* PrinterControl
		const progress = yield* control.progress(driverId).pipe(
			Effect.retry(Schedule.spaced(driverPoll)),
			Effect.repeat({
				schedule: Schedule.spaced(driverPoll),
				while: (reached) => reached._tag === "Running",
			}),
		)

		if (progress._tag === "Failed") yield* fail(commandId, order, progress.failure)
	}).pipe(Effect.timeoutOption(commandWindow), Effect.asVoid)

const expire = (commandId: string, order: PrinterOrder) =>
	Effect.sleep(commandWindow).pipe(Effect.andThen(fail(commandId, order, notThroughFailure)))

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
			state: "pending",
			error: Option.none(),
			requestedAt: yield* DateTime.nowAsDate,
			settledAt: Option.none(),
		})

		if (!(yield* commands.begin(command))) return yield* new PrinterCommandWaiting()

		const sent = yield* control.send(order).pipe(Effect.result)

		if (sent._tag === "Failure") {
			const failed = yield* fail(command.id, order, sent.failure.failure)

			return Option.getOrElse(failed, () => command)
		}

		yield* Effect.forkDetach(followDriver(sent.success, command.id, order))
		yield* Effect.forkDetach(expire(command.id, order))

		return command
	}).pipe(Effect.withSpan("sendPrinterCommand"))
