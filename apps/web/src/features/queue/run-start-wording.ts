import type { PrintStart } from "@/models/print-start"

export const startQuestion = "The printer will heat and move. Is the plate empty and clean?"

// What the queue card says about the latest start of its run, or nothing when the start is not this run's or has finished its job.
export const startWords = (start: PrintStart | null | undefined, queueEntryId: string) => {
	if (start === null || start === undefined || start.queueEntryId !== queueEntryId) return undefined

	switch (start.state) {
		case "preparing":
			return "Opening the print in Studio…"
		case "starting":
			return "Starting"
		case "started":
			return undefined
		case "failed":
			return start.error?.message ?? "The start did not go through"
		default: {
			const _exhaustive: never = start.state
			return _exhaustive
		}
	}
}

export const isStarting = (start: PrintStart | null | undefined) =>
	start?.state === "preparing" || start?.state === "starting"
