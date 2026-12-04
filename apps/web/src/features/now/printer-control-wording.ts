import { slotWords } from "@/features/shared/studio-wording"
import type {
	ButtonKind,
	FanName,
	HeaterName,
	PrinterCommand,
	PrinterControl,
	PrinterOrder,
	SpeedLevel,
} from "@/models/printer-command"
import type { PrinterState } from "@/models/printer-status"

export const notSetUp = "Printer control is not set up"

export const speedWords: Readonly<Record<SpeedLevel, string>> = {
	silent: "Silent",
	standard: "Standard",
	sport: "Sport",
	ludicrous: "Ludicrous",
}

export const heaterWords: Readonly<Record<HeaterName, string>> = {
	"left-nozzle": "Left nozzle",
	"right-nozzle": "Right nozzle",
	bed: "Bed",
	chamber: "Chamber",
}

export const fanWords: Readonly<Record<FanName, string>> = {
	part: "part cooling fan",
	"left-aux": "left auxiliary fan",
	"right-aux": "right auxiliary fan",
	exhaust: "exhaust fan",
}

// The X2D's own limits. The server refuses more as well, and refuses a nozzle above its filament's maximum.
export const printerMaximumC: Readonly<Record<HeaterName, number>> = {
	"left-nozzle": 300,
	"right-nozzle": 300,
	bed: 120,
	chamber: 65,
}

export const pendingWords = ({ order }: PrinterCommand): string => {
	switch (order.kind) {
		case "pause":
			return "Pausing…"
		case "resume":
			return "Resuming…"
		case "stop":
			return "Stopping…"
		case "skip-objects":
			return "Skipping…"
		case "slot-load":
			return `Loading ${slotWords(order.slot)}…`
		case "slot-unload":
			return `Unloading ${slotWords(order.slot)}…`
		case "speed":
			return `Setting ${speedWords[order.level]}…`
		case "temperature":
			return order.targetC === 0
				? `Turning the ${heaterWords[order.heater].toLowerCase()} off…`
				: `Setting the ${heaterWords[order.heater].toLowerCase()} to ${order.targetC} °C…`
		case "fan":
			return `Setting the ${fanWords[order.fan]} to ${order.percent}%…`
		default: {
			const _exhaustive: never = order
			return _exhaustive
		}
	}
}

// The print buttons the printer's reported state allows, in the order the card shows them.
export const printButtons = (state: PrinterState): ReadonlyArray<ButtonKind> => {
	if (state === "printing") return ["pause", "stop"]

	if (state === "paused") return ["resume", "stop"]

	return []
}

// Studio offers a skip while a print runs, and the printer takes one while paused too.
export const canSkip = (state: PrinterState) => state === "printing" || state === "paused"

const printing = (state: PrinterState) => state === "printing" || state === "paused"

// Whether the printer controls offer the control that sends this order in the printer's reported state. A load or unload shows on its slot card instead.
export const isOffered = (order: PrinterOrder, state: PrinterState): boolean => {
	if (state === "offline") return false

	switch (order.kind) {
		case "pause":
		case "resume":
		case "stop":
			return printButtons(state).includes(order.kind)
		case "skip-objects":
			return canSkip(state)
		case "speed":
			return printing(state)
		case "temperature":
			return !printing(state)
		case "fan":
			return true
		case "slot-load":
		case "slot-unload":
			return false
		default: {
			const _exhaustive: never = order
			return _exhaustive
		}
	}
}

export const pendingCommand = (control: PrinterControl | undefined) =>
	control?.command?.state === "pending" ? control.command : undefined

// A failure is shown only while its control is still offered, so an old one does not linger after the printer moved on.
export const failedCommand = (control: PrinterControl | undefined, state: PrinterState) => {
	const command = control?.command

	if (command?.state !== "failed") return undefined

	return isOffered(command.order, state) ? command : undefined
}

// A fan the printer reports between Studio's ten percent steps moves from the nearest step.
export const fanStep = (percent: number, direction: 1 | -1) =>
	Math.min(100, Math.max(0, Math.round(percent / 10) * 10 + direction * 10))
