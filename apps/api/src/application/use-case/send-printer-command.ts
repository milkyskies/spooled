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
import { heaterWords } from "../../domain/models/printer-setting"
import { FilamentRepository } from "../../domain/repositories/filament-repository"
import { PrinterSlotRepository } from "../../domain/repositories/printer-slot-repository"
import { IdGenerator } from "../../domain/services/id-generator"
import { nozzleOf, refusalOf } from "../../domain/services/printer-command-effect"
import { PrinterCommands } from "../../domain/services/printer-commands"
import { PrinterControl } from "../../domain/services/printer-control"
import { PrinterMonitor } from "../../domain/services/printer-monitor"
import { recordDriverFailure } from "./failure-log"

// A command that no report confirms in this time is given up, so the owner can try again.
export const commandWindow = "20 seconds"

export const notThrough = "Studio didn't get the command through"

// A command does nothing twice: a second pause of a paused print, or a light already on, is refused before it reaches Studio.
export const notThroughFailure = notConfirmed(
	notThrough,
	"safe",
	"Look at the printer card; if the printer still shows the old state, send the command again",
).failure

const driverPoll = "1 second"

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
	}).pipe(Effect.timeoutOption(commandWindow), Effect.asVoid)

const expire = (commandId: string, order: PrinterOrder) =>
	Effect.sleep(commandWindow).pipe(Effect.andThen(fail(commandId, order, notThroughFailure)))

// A nozzle target above the safe maximum of the filament in that nozzle is refused. A nozzle whose slot or spool spooled does not know is held only to the printer's own limit.
const filamentRefusal = (order: PrinterOrder, reading: PrinterReading) =>
	Effect.gen(function* () {
		const slot = Option.flatMap(nozzleOf(order, reading), (nozzle) => nozzle.slot)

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

export const sendPrinterCommand = (order: PrinterOrder) =>
	Effect.gen(function* () {
		const control = yield* PrinterControl
		const commands = yield* PrinterCommands
		const monitor = yield* PrinterMonitor
		const ids = yield* IdGenerator

		if (!control.setUp) return yield* new PrinterControlNotSetUp()

		const reading = yield* monitor.latest
		const reason = yield* Option.match(refusalOf(order, reading), {
			onSome: (refused) => Effect.succeed(Option.some(refused)),
			onNone: () => filamentRefusal(order, reading),
		})

		if (Option.isSome(reason)) return yield* new PrinterCommandNotAllowed({ reason: reason.value })

		const command = new PrinterCommand({
			id: yield* ids.nextId(),
			order,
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
