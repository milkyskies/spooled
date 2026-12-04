import { Option } from "effect"
import type { PrinterReading } from "../models/live-printer-status"
import type { PrinterOrder } from "../models/printer-command"
import {
	type FanName,
	fanWords,
	type HeaterName,
	heaterWords,
	printerMaximumC,
	speedWords,
} from "../models/printer-setting"
import { type StudioSlot, slotNameOf } from "../models/studio-slot"

// The air duct reports a fan's percent exactly, but the printer may round a step to its own sixteen fan levels.
const fanTolerancePercent = 7

const heaterOf = (reading: PrinterReading, heater: HeaterName) => {
	switch (heater) {
		case "left-nozzle":
			return reading.leftNozzle
		case "right-nozzle":
			return reading.rightNozzle
		case "bed":
			return reading.bed
		case "chamber":
			return reading.chamber
		default: {
			const _exhaustive: never = heater
			return _exhaustive
		}
	}
}

const fanOf = (reading: PrinterReading, fan: FanName) =>
	Option.fromNullishOr(reading.fans.find((candidate) => candidate.id === fan))

const isPrinting = ({ state }: PrinterReading) => state === "printing" || state === "paused"

// The nozzles a slot feeds now, by the printer's report.
const feedsFrom = (reading: PrinterReading, slot: StudioSlot) =>
	reading.feeds.filter((feed) => Option.contains(feed.slot, slotNameOf(slot)))

// Only the printer's own report proves a command worked. A stop shows as a finished, failed or idle printer, because the printer reports a cancelled print as failed and then rests. A skip shows once the printer's skipped list holds every asked object. A load shows as a nozzle fed from the slot, and an unload as no nozzle fed from it.
export const reportShows = (order: PrinterOrder, reading: PrinterReading) => {
	const { state } = reading

	switch (order.kind) {
		case "pause":
			return state === "paused"
		case "resume":
			return state === "printing"
		case "stop":
			return state === "finished" || state === "failed" || state === "idle"
		case "skip-objects":
			return order.objectIds.every((id) => reading.skippedObjects.includes(id))
		case "slot-load":
			return feedsFrom(reading, order.slot).length > 0
		case "slot-unload":
			return reading.feeds.length > 0 && feedsFrom(reading, order.slot).length === 0
		case "speed":
			return Option.contains(reading.speed, order.level)
		case "temperature":
			return Option.exists(heaterOf(reading, order.heater), ({ target }) =>
				Option.contains(target, order.targetC),
			)
		case "fan":
			return Option.exists(
				fanOf(reading, order.fan),
				({ percent }) => Math.abs(percent - order.percent) <= fanTolerancePercent,
			)
		default: {
			const _exhaustive: never = order
			return _exhaustive
		}
	}
}

// Why the printer's last report rules the command out, or None when it may be sent.
export const refusalOf = (order: PrinterOrder, reading: PrinterReading): Option.Option<string> => {
	const { state } = reading

	if (state === "offline") return Option.some("The printer is not reporting")

	switch (order.kind) {
		case "pause":
			return state === "printing" ? Option.none() : Option.some("The printer is not printing")
		case "resume":
			return state === "paused" ? Option.none() : Option.some("The print is not paused")
		case "stop":
			return isPrinting(reading) ? Option.none() : Option.some("No print is running")
		case "speed":
			if (!isPrinting(reading))
				return Option.some("The speed can only change while a print is running")

			return Option.contains(reading.speed, order.level)
				? Option.some(`The print already runs at ${speedWords[order.level]}`)
				: Option.none()
		case "temperature": {
			if (isPrinting(reading))
				return Option.some("Change the temperature in the slicer, or stop the print")

			const maximum = printerMaximumC[order.heater]

			return order.targetC > maximum
				? Option.some(`The ${heaterWords[order.heater]} goes up to ${maximum} °C on this printer`)
				: Option.none()
		}
		case "fan":
			return Option.isNone(fanOf(reading, order.fan))
				? Option.some(`The printer does not list its ${fanWords[order.fan]}`)
				: Option.none()
		case "skip-objects":
			if (!isPrinting(reading)) return Option.some("No print is running")

			return order.objectIds.every((id) => reading.skippedObjects.includes(id))
				? Option.some("The printer has already skipped those objects")
				: Option.none()
		case "slot-load":
			if (isPrinting(reading)) return Option.some("A print is running")

			return feedsFrom(reading, order.slot).length > 0
				? Option.some(`${order.slot} is already loaded`)
				: Option.none()
		case "slot-unload":
			if (isPrinting(reading)) return Option.some("A print is running")

			if (reading.feeds.length === 0)
				return Option.some("The printer has not said which slot is loaded")

			return feedsFrom(reading, order.slot).length === 0
				? Option.some(`${order.slot} is not loaded`)
				: Option.none()
		default: {
			const _exhaustive: never = order
			return _exhaustive
		}
	}
}

// The slot whose filament is in the nozzle a temperature order heats, if the printer has said.
export const slotHeatedBy = (order: PrinterOrder, reading: PrinterReading) => {
	if (order.kind !== "temperature") return Option.none()

	const heater = order.heater

	if (heater !== "left-nozzle" && heater !== "right-nozzle") return Option.none()

	return Option.fromNullishOr(reading.feeds.find((feed) => feed.nozzle === heater)).pipe(
		Option.flatMap((feed) => feed.slot),
	)
}
