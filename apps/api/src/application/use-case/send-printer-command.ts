import { DateTime, type Duration, Effect, Option, Schedule } from "effect"
import { type DriverFailure, notConfirmed } from "../../domain/models/driver-failure"
import type { PrinterReading } from "../../domain/models/live-printer-status"
import {
	type DirectOrder,
	type FeedOrder,
	isFeedOrder,
	PrinterCommand,
	PrinterCommandNotAllowed,
	PrinterCommandWaiting,
	PrinterControlNotSetUp,
	type PrinterOrder,
} from "../../domain/models/printer-command"
import type { PrinterFault } from "../../domain/models/printer-fault"
import { heaterWords } from "../../domain/models/printer-setting"
import { FilamentRepository } from "../../domain/repositories/filament-repository"
import { PrinterSlotRepository } from "../../domain/repositories/printer-slot-repository"
import { IdGenerator } from "../../domain/services/id-generator"
import { refusalOf, slotHeatedBy } from "../../domain/services/printer-command-effect"
import { PrinterCommands } from "../../domain/services/printer-commands"
import { type DriverCommand, PrinterControl } from "../../domain/services/printer-control"
import { PrinterMonitor } from "../../domain/services/printer-monitor"
import { forkNoted, recordDriverFailure } from "./failure-log"

// A command that no report confirms in this time is given up, so the owner can try again.
export const commandWindow = "20 seconds"

// A load heats the nozzle, feeds the filament through the AMS and purges; an unload heats, cuts and pulls it back. Studio estimates 29 seconds for each on the X2D and owners report up to about 3 minutes for a whole change, so the window allows more.
export const feedWindow = "5 minutes"

export const notThrough = "Studio didn't get the command through"

// A command does nothing twice: a second pause of a paused print is refused before it reaches Studio.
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

export const failureOnTimeout = (order: PrinterOrder) =>
	isFeedOrder(order) ? feedNotConfirmed : notThroughFailure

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

const expire = (
	commandId: string,
	command: DriverCommand,
	window: Duration.Input,
	failure: DriverFailure,
) => Effect.sleep(window).pipe(Effect.andThen(fail(commandId, command, failure)))

const faultKeys = (reading: PrinterReading) => new Set(reading.faults.map((fault) => fault.key))

// A fault the printer raises while it loads or unloads, such as filament that does not reach the nozzle, fails the command with the printer's own words. Faults listed before the press are old news.
const watchFaults = (commandId: string, command: DriverCommand, before: ReadonlySet<string>) =>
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
			(latest) => latest.id === commandId && latest.state === "pending",
		)

		if (stillPending) yield* fail(commandId, command, faultFailure(fresh))
	})

// A nozzle target above the safe maximum of the filament in that nozzle is refused. A nozzle whose slot or spool spooled does not know is held only to the printer's own limit.
const filamentRefusal = (order: PrinterOrder, reading: PrinterReading) =>
	Effect.gen(function* () {
		const slot = slotHeatedBy(order, reading)

		if (order.kind !== "temperature" || Option.isNone(slot)) return Option.none<string>()

		const slots = yield* (yield* PrinterSlotRepository).findAll()
		const key = Option.fromNullishOr(slots.find((held) => held.slot === slot.value)).pipe(
			Option.flatMap((held) => held.filamentKey),
		)

		if (Option.isNone(key)) return Option.none<string>()

		const filament = yield* (yield* FilamentRepository).findByKey(key.value)
		const nozzle = heaterWords[order.heater]

		return Option.flatMap(filament, ({ name, limits }) =>
			Option.flatMap(limits, ({ nozzleMaxC }) =>
				order.targetC > nozzleMaxC
					? Option.some(
							`${name} in the ${nozzle} is safe up to ${nozzleMaxC} °C, below ${order.targetC} °C`,
						)
					: Option.none(),
			),
		)
	})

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

		const reading = yield* monitor.latest
		const refusal = refusalOf(order, reading)

		if (Option.isSome(refusal)) {
			return yield* new PrinterCommandNotAllowed({ reason: refusal.value })
		}

		const command = new PrinterCommand({
			id: yield* ids.nextId(),
			order,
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

		yield* followDriver(sent.success, command.id, toDriver).pipe(
			Effect.timeoutOption(window),
			forkNoted("driver", "follow a printer command"),
		)
		yield* expire(command.id, toDriver, window, failureOnTimeout(order)).pipe(
			forkNoted("driver", "give up a printer command"),
		)

		if (isFeedOrder(order))
			yield* watchFaults(command.id, toDriver, faultKeys(reading)).pipe(
				Effect.timeoutOption(window),
				forkNoted("driver", "watch a load or unload for faults"),
			)

		return command
	}).pipe(Effect.withSpan("sendToPrinter", { attributes: { "command.kind": order.kind } }))

// The filament check sits here and not in sendToPrinter, so a skip needs no slot or filament records. The printer's own refusal goes first, because it says why nothing can be sent at all.
export const sendPrinterCommand = (order: Exclude<DirectOrder, FeedOrder>) =>
	Effect.gen(function* () {
		const reading = yield* (yield* PrinterMonitor).latest
		const reason = Option.isSome(refusalOf(order, reading))
			? Option.none<string>()
			: yield* filamentRefusal(order, reading)

		if (Option.isSome(reason)) return yield* new PrinterCommandNotAllowed({ reason: reason.value })

		return yield* sendToPrinter(order, order)
	}).pipe(Effect.withSpan("sendPrinterCommand"))

// The driver selects the slot on Studio's Device tab and presses Load or Unload. Studio picks the nozzle.
export const sendFeedCommand = (order: FeedOrder) =>
	sendToPrinter(order, order, feedWindow).pipe(Effect.withSpan("sendFeedCommand"))
