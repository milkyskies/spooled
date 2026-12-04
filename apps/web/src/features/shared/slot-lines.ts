import { slotDisplayName } from "@/models/printer-slot"
import type { SlotLine } from "@/models/slot-line"

const grams = (value: number) => `${Math.round(value * 10) / 10} g`

// The warning for a line, or undefined for a line that is fine.
export const slotWarning = (line: SlotLine): string | undefined => {
	switch (line._tag) {
		case "Enough":
			return undefined
		case "Short":
			return `${slotDisplayName(line.slot)}, ${line.filamentName}: ${grams(line.leftGrams)} left, ${grams(line.neededGrams)} needed`
		case "NoSpool":
			return line.waiting
				? `${slotDisplayName(line.slot)} waits for someone to say which spool it holds`
				: `${slotDisplayName(line.slot)} holds no spool spooled knows`
		case "NoSlot":
			return `${line.filamentName}: no slot holds it, ${grams(line.neededGrams)} needed`
		case "Unknown":
			return line.reason
		default: {
			const _exhaustive: never = line

			return _exhaustive
		}
	}
}

export const slotWarnings = (lines: ReadonlyArray<SlotLine>): ReadonlyArray<string> =>
	lines.flatMap((line) => {
		const warning = slotWarning(line)

		return warning === undefined ? [] : [warning]
	})
