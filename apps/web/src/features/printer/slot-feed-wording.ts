import { slotTitle, slotWords } from "@/features/shared/studio-wording"
import { isFeedOrder, type PrinterCommand, type PrinterControl } from "@/models/printer-command"
import type { NozzleFeed, NozzlePosition, PrinterState } from "@/models/printer-status"
import type { StudioSlot } from "@/models/studio-job"

// The printer's name for the slot Studio calls A1 to A4 or Ext. Studio's Ext is the holder that feeds the right nozzle.
export const reportedSlotOf = (slot: StudioSlot): string => {
	switch (slot) {
		case "A1":
			return "ams1-1"
		case "A2":
			return "ams1-2"
		case "A3":
			return "ams1-3"
		case "A4":
			return "ams1-4"
		case "Ext":
			return "external"
		default: {
			const _exhaustive: never = slot
			return _exhaustive
		}
	}
}

const nozzleWords: Record<NozzlePosition, string> = {
	"left-nozzle": "the left nozzle",
	"right-nozzle": "the right nozzle",
}

// The nozzle the slot is loaded on, or undefined when no nozzle reports it.
export const loadedOn = (feeds: ReadonlyArray<NozzleFeed>, slot: StudioSlot) =>
	feeds.find((feed) => feed.slot === reportedSlotOf(slot))?.nozzle

export const feedLine = (feeds: ReadonlyArray<NozzleFeed>, slot: StudioSlot) => {
	if (feeds.length === 0) return "The printer has not said what is loaded"

	const nozzle = loadedOn(feeds, slot)

	return nozzle === undefined ? "Not loaded" : `Loaded on ${nozzleWords[nozzle]}`
}

export const unloadLabel = (slot: StudioSlot) => `Unload ${slotTitle(slot)}`

// Unloading heats the nozzle and cannot be stopped from the app, so the question says so before anything is sent.
export const unloadQuestion = (slot: StudioSlot) =>
	`Unload ${slotWords(slot)}? The printer heats the nozzle, cuts the filament and pulls it back. It takes a few minutes and only the printer's screen can stop it. Stay at the printer.`

// Why Unload is off, or undefined when they may be pressed.
export const feedBlocked = (state: PrinterState, setUp: boolean) => {
	if (!setUp) return "Printer control is not set up"

	if (state === "offline") return "The printer is not reporting"

	if (state === "printing" || state === "paused") return "A print is running"

	return undefined
}

const isForSlot = (command: PrinterCommand | undefined, slot: StudioSlot) =>
	command !== undefined && isFeedOrder(command.order) && command.order.slot === slot

export const pendingFeed = (control: PrinterControl | undefined, slot: StudioSlot) => {
	const command = control?.command

	return command?.state === "pending" && isForSlot(command, slot) ? command : undefined
}

export const failedFeed = (control: PrinterControl | undefined, slot: StudioSlot) => {
	const command = control?.command

	return command?.state === "failed" && isForSlot(command, slot) ? command : undefined
}
