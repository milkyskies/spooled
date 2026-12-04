import type { PrinterState, PrinterStatus } from "@/models/printer-status"

export const stateLabel: Record<PrinterState, string> = {
	offline: "Offline",
	idle: "Idle",
	printing: "Printing",
	paused: "Paused",
	finished: "Finished",
	failed: "Failed",
}

export const stateTone: Record<PrinterState, string> = {
	offline: "text-muted-foreground",
	idle: "text-foreground",
	printing: "text-live",
	paused: "text-foreground",
	finished: "text-live",
	failed: "text-late",
}

export const plateLine = (status: PrinterStatus) =>
	status.plate ?? (status.connected ? "No plate on the bed" : "No report from the printer")

// The stage repeats the state word while it says nothing more, such as Printing under Printing.
export const stageLine = (status: PrinterStatus) =>
	status.stage !== undefined && status.stage !== stateLabel[status.state] ? status.stage : undefined
