import { slotWords } from "@/features/shared/studio-wording"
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
		case "skip-objects":
			return "Skipping…"
		case "slot-load":
			return command.slot === undefined ? "Loading…" : `Loading ${slotWords(command.slot)}…`
		case "slot-unload":
			return command.slot === undefined ? "Unloading…" : `Unloading ${slotWords(command.slot)}…`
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

// Studio offers a skip while a print runs, and the printer takes one while paused too.
export const canSkip = (state: PrinterState) => state === "printing" || state === "paused"

export const pendingCommand = (control: PrinterControl | undefined) =>
	control?.command?.state === "pending" ? control.command : undefined

// A failure is shown only while its button is still offered, so an old one does not linger after the printer moved on.
export const failedCommand = (control: PrinterControl | undefined, state: PrinterState) => {
	const command = control?.command

	if (command?.state !== "failed") return undefined

	const offered: ReadonlyArray<PrinterCommandKind> = [
		...printButtons(state),
		...(canSkip(state) ? ["skip-objects" as const] : []),
	]

	return offered.includes(command.kind) ? command : undefined
}
