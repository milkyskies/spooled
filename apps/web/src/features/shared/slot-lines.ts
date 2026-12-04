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

// One filament of the next run as a chip on the Printer tab. A chip that is not ready says the queue's warning, so the two screens never disagree, and then the fix.
export interface FilamentChip {
	readonly ready: boolean
	readonly text: string
	readonly fix: string | undefined
}

const fixOf = (line: SlotLine): string | undefined => {
	switch (line._tag) {
		case "Enough":
		case "Unknown":
			return undefined
		case "Short":
			return "put a fuller spool in"
		case "NoSpool":
			return "set the slot"
		case "NoSlot":
			return "put that spool in"
		default: {
			const _exhaustive: never = line

			return _exhaustive
		}
	}
}

export const filamentChip = (line: SlotLine): FilamentChip => {
	const warning = slotWarning(line)

	if (warning === undefined && line._tag === "Enough")
		return {
			ready: true,
			text: `${slotDisplayName(line.slot)} ${line.filamentName}`,
			fix: undefined,
		}

	return { ready: false, text: warning ?? "", fix: fixOf(line) }
}

// The slots a run draws from, by spooled's slot names.
export const slotsUsed = (lines: ReadonlyArray<SlotLine>): ReadonlySet<string> =>
	new Set(lines.flatMap((line) => ("slot" in line ? [line.slot] : [])))
