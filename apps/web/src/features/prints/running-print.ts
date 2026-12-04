import { faultWording } from "@/features/now/fault-wording"
import { printEndWording } from "@/features/printer/print-end"
import { formatMinutes } from "@/lib/format"
import type { PrinterState, PrinterStatus } from "@/models/printer-status"

export interface RunningPrint {
	readonly label: string
	readonly name: string
	readonly progress: string | undefined
	readonly left: string | undefined
	readonly fault: string | undefined
}

const runningLabel = (state: PrinterState) => {
	switch (state) {
		case "printing":
			return "Printing"
		case "paused":
			return "Paused"
		case "offline":
		case "idle":
		case "finished":
		case "failed":
			return undefined
		default: {
			const exhaustive: never = state

			return exhaustive
		}
	}
}

// Undefined when nothing is running or the printer cannot be reached.
export const runningPrint = (status: PrinterStatus): RunningPrint | undefined => {
	const label = runningLabel(status.state)

	if (!status.connected || label === undefined) return undefined

	return {
		label,
		name: status.plate ?? "No plate recorded",
		progress: status.progressPercent === undefined ? undefined : `${status.progressPercent}%`,
		left:
			status.remainingMinutes === undefined
				? undefined
				: [`${formatMinutes(status.remainingMinutes)} left`, printEndWording(status)]
						.filter((part) => part !== undefined)
						.join(" · "),
		fault: faultWording(status.faults)?.title,
	}
}
