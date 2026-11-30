import type { QueueEntry } from "@/models/queue-entry"
import type { Readiness } from "@/models/readiness"

export interface PrintingNotReady {
	readonly id: string
	readonly title: string
	readonly readiness: Readiness
}

export const printingNotReady = (
	entries: ReadonlyArray<QueueEntry>,
): ReadonlyArray<PrintingNotReady> =>
	entries.flatMap(({ id, title, status, readiness }) =>
		status === "printing" && readiness && !readiness.ready ? [{ id, title, readiness }] : [],
	)
