import { DateTime, Effect, Option, Schedule } from "effect"
import { type DriverFailure, notConfirmed } from "../../domain/models/driver-failure"
import type { PrinterReading } from "../../domain/models/live-printer-status"
import {
	PrinterCommand,
	PrinterCommandNotAllowed,
	PrinterCommandWaiting,
	PrinterControlNotSetUp,
	type PrinterOrder,
} from "../../domain/models/printer-command"
import type { PrinterFault } from "../../domain/models/printer-fault"
import { IdGenerator } from "../../domain/services/id-generator"
import { refusalOf } from "../../domain/services/printer-command-effect"
import { PrinterCommands } from "../../domain/services/printer-commands"
import { PrinterControl } from "../../domain/services/printer-control"
import { PrinterMonitor } from "../../domain/services/printer-monitor"
import { recordDriverFailure } from "./failure-log"

// A command that no report confirms in this time is given up, so the owner can try again.
export const commandWindow = "20 seconds"

// A load heats the nozzle, feeds the filament through the AMS and purges; an unload heats, cuts and pulls it back. Bambu documents neither time, so the window allows several times a minute or two.
export const feedWindow = "5 minutes"

export const windowOf = (order: PrinterOrder) =>
	order.kind === "slot-load" || order.kind === "slot-unload" ? feedWindow : commandWindow

export const notThrough = "Studio didn't get the command through"

// Pause, resume and stop do nothing twice: a second pause of a paused print is refused before it reaches Studio.
export const notThroughFailure = notConfirmed(
	notThrough,
	"safe",
	"Look at the printer card; if the printer still shows the old state, send the command again",
).failure

// A load or unload that was pressed may still be running on the printer, and a second one would heat and move again.
export const feedNotConfirmed = notConfirmed(
	"The printer did not report the filament moved",
	"never",
	"Look at the printer's screen; when it rests, read the slot card again before you load or unload",
).failure

const failureOnTimeout = (order: PrinterOrder) =>
	order.kind === "slot-load" || order.kind === "slot-unload" ? feedNotConfirmed : notThroughFailure

const driverPoll = "1 second"
const faultPoll = "1 second"

const faultFailure = (faults: ReadonlyArray<PrinterFault>): DriverFailure => {
	const words = faults.map((fault) =>
		Option.match(fault.text, {
			onNone: () => fault.code,
			onSome: (text) => `${fault.code} ${text}`,
		}),
	)

	return {
		kind: "PrinterRefused",
		message: `The printer reported a fault: ${words.join("; ")}`,
		retry: "after-fix",
		fix: "Clear the fault on the printer's screen, then load or unload again",
		detail: Object.fromEntries(
			faults.map((fault) => [fault.code, Option.getOrElse(fault.text, () => "")]),
		),
	}
}

const fail = (id: string, order: PrinterOrder, failure: DriverFailure) =>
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

		if (Option.isSome(settled)) yield* recordDriverFailure(order, failure)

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
	}).pipe(Effect.timeoutOption(windowOf(order)), Effect.asVoid)

const expire = (commandId: string, order: PrinterOrder) =>
	Effect.sleep(windowOf(order)).pipe(
		Effect.andThen(fail(commandId, order, failureOnTimeout(order))),
	)

const faultKeys = (reading: PrinterReading) => new Set(reading.faults.map((fault) => fault.key))

// A fault the printer raises while it loads or unloads, such as filament that does not reach the nozzle, fails the command with the printer's own words. Faults listed before the press are old news.
const watchFaults = (commandId: string, order: PrinterOrder, before: ReadonlySet<string>) =>
	Effect.gen(function* () {
		const monitor = yield* PrinterMonitor
		const commands = yield* PrinterCommands
		const fresh = yield* monitor.latest.pipe(
			Effect.map((reading) => reading.faults.filter((fault) => !before.has(fault.key))),
			Effect.repeat({
				schedule: Schedule.spaced(faultPoll),
				while: (faults) => faults.length === 0,
			}),
		)
		const stillPending = Option.exists(
			yield* commands.latest,
			(command) => command.id === commandId && command.state === "pending",
		)

		if (stillPending) yield* fail(commandId, order, faultFailure(fresh))
	}).pipe(Effect.timeoutOption(windowOf(order)), Effect.asVoid)

export const sendPrinterCommand = (order: PrinterOrder) =>
	Effect.gen(function* () {
		const control = yield* PrinterControl
		const commands = yield* PrinterCommands
		const monitor = yield* PrinterMonitor
		const ids = yield* IdGenerator

		if (!control.setUp) return yield* new PrinterControlNotSetUp()

		const reading = yield* monitor.latest
		const refusal = refusalOf(order, reading)

		if (Option.isSome(refusal)) {
			return yield* new PrinterCommandNotAllowed({ reason: refusal.value })
		}

		const command = new PrinterCommand({
			id: yield* ids.nextId(),
			kind: order.kind,
			slot: "slot" in order ? Option.some(order.slot) : Option.none(),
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

		if (order.kind === "slot-load" || order.kind === "slot-unload")
			yield* Effect.forkDetach(watchFaults(command.id, order, faultKeys(reading)))

		return command
	}).pipe(Effect.withSpan("sendPrinterCommand"))
