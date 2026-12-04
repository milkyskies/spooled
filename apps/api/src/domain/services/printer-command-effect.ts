import { Array as Arr, Option } from "effect"
import type { PrinterReading } from "../models/live-printer-status"
import type { PrinterCommand, PrinterOrder } from "../models/printer-command"
import { type StudioSlot, slotNameOf } from "../models/studio-slot"

// None for a skip that names no objects, or a load or unload kept without its slot, which spooled never sends.
export const orderOf = (command: PrinterCommand): Option.Option<PrinterOrder> => {
	switch (command.kind) {
		case "pause":
		case "resume":
		case "stop":
			return Option.some({ kind: command.kind })
		case "skip-objects":
			return Arr.isReadonlyArrayNonEmpty(command.objectIds)
				? Option.some({ kind: command.kind, objectIds: command.objectIds })
				: Option.none()
		case "slot-load":
		case "slot-unload": {
			const kind = command.kind

			return Option.map(command.slot, (slot) => ({ kind, slot }))
		}
		default: {
			const _exhaustive: never = command.kind
			return _exhaustive
		}
	}
}

const running = (state: PrinterReading["state"]) => state === "printing" || state === "paused"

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
			return running(state) ? Option.none() : Option.some("No print is running")
		case "skip-objects":
			if (!running(state)) return Option.some("No print is running")

			return order.objectIds.every((id) => reading.skippedObjects.includes(id))
				? Option.some("The printer has already skipped those objects")
				: Option.none()
		case "slot-load":
			if (running(state)) return Option.some("A print is running")

			return feedsFrom(reading, order.slot).length > 0
				? Option.some(`${order.slot} is already loaded`)
				: Option.none()
		case "slot-unload":
			if (running(state)) return Option.some("A print is running")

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
