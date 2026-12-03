import type { AlertId } from "../models/alert-id"
import type { PrinterJobId } from "../models/print-job"
import type { UpkeepTaskId } from "../models/upkeep"

// A key starts with the kind of thing it names, so every open alert of one kind can be closed together.
export const alertKeys = {
	printEnd: (printerJobId: PrinterJobId) => `end:${printerJobId}`,
	problems: "problem:",
	problem: (code: number) => `problem:${code}`,
	short: (printerJobId: PrinterJobId) => `short:${printerJobId}`,
	mismatch: (slot: string, spoolId: string, reported: string) =>
		`mismatch:${slot}:${spoolId}:${reported}`,
	humidity: (unit: string, since: Date) => `humidity:${unit}:${since.toISOString()}`,
	lost: (firstSeenAt: Date) => `lost:${firstSeenAt.toISOString()}`,
	upkeep: (taskId: UpkeepTaskId, since: Date) => `upkeep:${taskId}:${since.toISOString()}`,
	studioControl: (message: string) => `studio-control:${message}`,
	summary: (id: AlertId) => `summary:${id}`,
	test: (id: AlertId) => `test:${id}`,
}
