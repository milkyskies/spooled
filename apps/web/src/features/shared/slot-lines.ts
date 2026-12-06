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
		case "Outside":
			return undefined
		default: {
			const _exhaustive: never = line

			return _exhaustive
		}
	}
}

type OutsideLine = Extract<SlotLine, { readonly _tag: "Outside" }>

export type OutsideFile = OutsideLine["file"]

// A print sent from Studio or the printer's screen. Only a start in spooled sends a kept file, so this says what spooled knows of the file instead.
export const outsideStartText = (file: OutsideFile): string => {
	switch (file) {
		case "saving":
			return "Started outside spooled, saving its file"
		case "from-version":
			return "Started outside spooled, from a plate version"
		case "not-from-plate":
			return "Started outside spooled, not from a plate"
		case "no-file":
			return "Started outside spooled, no file kept"
		default: {
			const _exhaustive: never = file

			return _exhaustive
		}
	}
}

const outsideText = (line: OutsideLine) => {
	const start = outsideStartText(line.file)

	if (line.filaments.length === 0) return `${start}, grams unknown`

	const uses = line.filaments
		.map(({ grams, type }) => `${Math.round(grams * 100) / 100} g ${type}`)
		.join(" and ")
	const minutes = line.minutes === null ? "" : ` (about ${line.minutes} min)`

	return `${start}. The file uses ${uses}${minutes}.`
}

// What the card says of a print started outside spooled, or undefined for a print spooled knows.
export const outsideNote = (lines: ReadonlyArray<SlotLine>): string | undefined => {
	const outside = lines.find((line): line is OutsideLine => line._tag === "Outside")

	return outside === undefined ? undefined : outsideText(outside)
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
		case "Outside":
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
