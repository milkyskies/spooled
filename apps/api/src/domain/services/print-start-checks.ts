import { Array as Arr, Option } from "effect"
import type { PrinterReading } from "../models/live-printer-status"
import type { PlateClearance } from "../models/plate-clearance"
import type { StudioMappingRow } from "../models/print-start"
import type { SlotName } from "../models/printer-slot"
import type { QueueEntryId, QueueStatus } from "../models/queue-entry"
import { SlotLine } from "../models/slot-line"
import { deltaE76 } from "./colour-distance"
import { describeSlotLine } from "./slot-lines"

// A filament of the plate with the slot spooled expects Studio to feed it from.
export type ExpectedFilament = {
	readonly name: string
	readonly material: string
	readonly colourHex: Option.Option<string>
	readonly slot: SlotName
}

// The kept sliced file of a plate, and which plate inside it to print.
export type FileToStart = { readonly id: string; readonly plate: number }

// What a start needs to know of a queued run, read once when the start is asked for.
export type RunToStart = {
	readonly queueEntryId: QueueEntryId
	readonly status: QueueStatus
	readonly plateName: Option.Option<string>
	readonly printAnyway: boolean
	readonly slotLines: ReadonlyArray<SlotLine>
	readonly expected: ReadonlyArray<ExpectedFilament>
	readonly file: Option.Option<FileToStart>
}

export const notCleared = "The plate is not cleared"

// A printer that has finished or failed rests there until the next print, so both count as free.
const isFree = (reading: PrinterReading) =>
	reading.state === "idle" || reading.state === "finished" || reading.state === "failed"

// A short spool is the owner's call, made with print anyway. Every other line names a slot that cannot feed the plate.
const blocksStart = (line: SlotLine, printAnyway: boolean) =>
	!SlotLine.guards.Enough(line) && !(SlotLine.guards.Short(line) && printAnyway)

// A print that ran while spooled was away leaves an old tap standing, and the printer's start time of its last print gives that away.
const clearedBeforeLastPrint = (reading: PrinterReading, clearance: PlateClearance) =>
	Option.exists(
		Option.all([reading.startedAt, clearance.changedAt]),
		([started, changed]) => started.getTime() > changed.getTime(),
	)

// Why the run may not start now, or None when every check passes.
export const startRefusal = (
	run: RunToStart,
	reading: PrinterReading,
	clearance: PlateClearance,
): Option.Option<string> => {
	if (clearance.state !== "cleared" || clearedBeforeLastPrint(reading, clearance)) {
		return Option.some(notCleared)
	}

	if (reading.state === "offline") return Option.some("The printer is not reporting")

	if (!isFree(reading)) return Option.some("The printer is busy with another print")

	if (run.status !== "queued") return Option.some("The run is not waiting in the queue")

	if (Option.isNone(run.plateName)) return Option.some("The run has no plate, so there is no file")

	if (Option.isNone(run.file)) return Option.some("spooled has no file for this plate")

	const blocking = Arr.getSomes(
		run.slotLines.filter((line) => blocksStart(line, run.printAnyway)).map(describeSlotLine),
	)

	if (blocking.length > 0) return Option.some(`The slots are not ready: ${blocking.join("; ")}`)

	if (run.expected.length === 0) return Option.some("spooled does not know the plate's filaments")

	return Option.none()
}

const amsLetters = ["A", "B", "C", "D"]

// Studio names an AMS tray by the unit's letter and the tray's number, and an external spool "Ext".
export const studioSlotLabel = (slot: SlotName): string => {
	const ams = /^ams([1-4])-([1-4])$/u.exec(slot)

	if (ams !== null) return `${amsLetters[Number(ams[1]) - 1]}${ams[2]}`

	return slot.startsWith("external") ? "Ext" : slot
}

const sameSlot = (studio: string, slot: SlotName) =>
	studio.trim().toUpperCase() === studioSlotLabel(slot).toUpperCase()

// The driver reads a colour from the dialog's pixels, which never match the recorded hex exactly. Two whites are closer than this, and white to light grey is further.
const colourTolerance = 15

const sameColour = (studio: Option.Option<string>, expected: Option.Option<string>) =>
	Option.isNone(studio) ||
	Option.isNone(expected) ||
	deltaE76(studio.value, expected.value) <= colourTolerance

// Studio writes a filament by its type on its colour box, such as "PETG", and a preset name such as "Bambu PETG HF" carries it too.
const sameFilament = (row: StudioMappingRow, expected: ExpectedFilament) =>
	row.filament.toUpperCase().includes(expected.material.toUpperCase()) &&
	sameColour(row.colourHex, expected.colourHex)

const colourWords = (colourHex: Option.Option<string>) =>
	Option.match(colourHex, { onNone: () => "", onSome: (hex) => ` (${hex})` })

const rowMismatch = (
	row: StudioMappingRow,
	expected: ReadonlyArray<ExpectedFilament>,
): Option.Option<string> => {
	const candidates = expected.filter((filament) => sameFilament(row, filament))
	const [first] = candidates

	if (first === undefined) {
		return Option.some(
			`Studio feeds ${row.filament}${colourWords(row.colourHex)} from ${row.slot}, and spooled expects no such filament on this plate`,
		)
	}

	if (candidates.some((filament) => sameSlot(row.slot, filament.slot))) return Option.none()

	if (row.slot.trim() === "-") {
		return Option.some(
			`Studio could not give ${first.name} a slot, and spooled expects ${studioSlotLabel(first.slot)}`,
		)
	}

	return Option.some(
		`${first.name} comes from ${row.slot} in Studio, but spooled expects ${studioSlotLabel(first.slot)}`,
	)
}

// Each difference between the slots Studio's Send dialog shows and the slots spooled expects, by material and colour. Empty means they agree.
export const mappingMismatches = (
	expected: ReadonlyArray<ExpectedFilament>,
	mapping: ReadonlyArray<StudioMappingRow>,
): ReadonlyArray<string> => {
	const rows = Arr.getSomes(mapping.map((row) => rowMismatch(row, expected)))
	const missing = expected
		.filter((filament) => !mapping.some((row) => sameFilament(row, filament)))
		.map((filament) => `${filament.name} is missing from Studio's slots`)

	return [...rows, ...missing]
}
