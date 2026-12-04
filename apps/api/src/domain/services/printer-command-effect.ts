import { Array as Arr, Option } from "effect"
import type { PrinterReading } from "../models/live-printer-status"
import type { PrinterCommand, PrinterOrder } from "../models/printer-command"

// None for a skip that names no objects, which spooled never sends.
export const orderOf = (command: PrinterCommand): Option.Option<PrinterOrder> => {
	if (command.kind !== "skip-objects") return Option.some({ kind: command.kind })

	return Arr.isReadonlyArrayNonEmpty(command.objectIds)
		? Option.some({ kind: command.kind, objectIds: command.objectIds })
		: Option.none()
}

const running = (state: PrinterReading["state"]) => state === "printing" || state === "paused"

// Only the printer's own report proves a command worked. A stop shows as a finished, failed or idle printer, because the printer reports a cancelled print as failed and then rests. A skip shows once the printer's skipped list holds every asked object.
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
		default: {
			const _exhaustive: never = order
			return _exhaustive
		}
	}
}
