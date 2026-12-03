import type { PrinterCommand, PrinterCommandKind, PrinterControl } from "@/models/printer-command"
import type { PrinterState } from "@/models/printer-status"

export const notSetUp = "Printer control is not set up"

export const pendingWords = (command: PrinterCommand): string => {
	switch (command.kind) {
		case "pause":
			return "Pausing…"
		case "resume":
			return "Resuming…"
		case "stop":
			return "Stopping…"
		case "light":
			return command.lightOn ? "Turning the light on…" : "Turning the light off…"
		default: {
			const _exhaustive: never = command.kind
			return _exhaustive
		}
	}
}

// The print buttons the printer's reported state allows, in the order the card shows them.
export const printButtons = (state: PrinterState): ReadonlyArray<"pause" | "resume" | "stop"> => {
	if (state === "printing") return ["pause", "stop"]

	if (state === "paused") return ["resume", "stop"]

	return []
}

export const pendingCommand = (control: PrinterControl | undefined) =>
	control?.command?.state === "pending" ? control.command : undefined

// A failure is shown only while its button is still offered, so an old one does not linger after the printer moved on.
export const failedCommand = (control: PrinterControl | undefined, state: PrinterState) => {
	const command = control?.command

	if (command?.state !== "failed") return undefined

	const offered: ReadonlyArray<PrinterCommandKind> = [
		...printButtons(state),
		...(state === "offline" ? [] : ["light" as const]),
	]

	return offered.includes(command.kind) ? command : undefined
}
