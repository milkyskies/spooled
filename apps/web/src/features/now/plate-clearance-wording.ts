import { formatClock } from "@/lib/format"
import type { PlateClearance } from "@/models/plate-clearance"
import type { PrinterState } from "@/models/printer-status"

export type PlateLine = {
	readonly text: string
	// The one button beside the text: Plate cleared to clear it, Not cleared to undo a tap.
	readonly action: "clear" | "undo"
	readonly warning: string | undefined
}

// Nothing is ready to clear while a print runs, so the line is hidden then.
export const plateLine = (
	clearance: PlateClearance,
	printer: PrinterState,
	now: Date = new Date(),
): PlateLine | undefined => {
	if (printer === "printing" || printer === "paused" || clearance.state === "in_use") {
		return undefined
	}

	const warning = printer === "failed" ? "Remove all plastic from the plate" : undefined

	switch (clearance.state) {
		case "cleared":
			return {
				text:
					clearance.changedAt === undefined
						? "Plate cleared"
						: `Plate cleared at ${formatClock(clearance.changedAt, now)}`,
				action: "undo",
				warning: undefined,
			}
		case "not_cleared":
			return { text: "Plate not cleared", action: "clear", warning }
		case "unknown":
			return {
				text:
					clearance.changedAt === undefined
						? "Is the plate clear?"
						: "The last print ended while spooled was away. Is the plate clear?",
				action: "clear",
				warning,
			}
		default: {
			const _exhaustive: never = clearance.state
			return _exhaustive
		}
	}
}
