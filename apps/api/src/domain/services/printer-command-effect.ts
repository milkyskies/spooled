import { Option } from "effect"
import type { PrinterReading } from "../models/live-printer-status"
import type { PrinterCommand, PrinterOrder } from "../models/printer-command"

export const orderOf = (command: PrinterCommand): PrinterOrder =>
	command.kind === "light"
		? { kind: "light", on: Option.getOrElse(command.lightOn, () => false) }
		: { kind: command.kind }

// Only the printer's own report proves a command worked. A stop shows as a finished, failed or idle printer, because the printer reports a cancelled print as failed and then rests.
export const reportShows = (order: PrinterOrder, { state, chamberLight }: PrinterReading) => {
	switch (order.kind) {
		case "pause":
			return state === "paused"
		case "resume":
			return state === "printing"
		case "stop":
			return state === "finished" || state === "failed" || state === "idle"
		case "light":
			return Option.contains(chamberLight, order.on)
		default: {
			const _exhaustive: never = order
			return _exhaustive
		}
	}
}

// Why the printer's last report rules the command out, or None when it may be sent.
export const refusalOf = (
	order: PrinterOrder,
	{ state }: PrinterReading,
): Option.Option<string> => {
	if (state === "offline") return Option.some("The printer is not reporting")

	switch (order.kind) {
		case "pause":
			return state === "printing" ? Option.none() : Option.some("The printer is not printing")
		case "resume":
			return state === "paused" ? Option.none() : Option.some("The print is not paused")
		case "stop":
			return state === "printing" || state === "paused"
				? Option.none()
				: Option.some("No print is running")
		case "light":
			return Option.none()
		default: {
			const _exhaustive: never = order
			return _exhaustive
		}
	}
}
