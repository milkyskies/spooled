import { Option } from "effect"
import type { PlateRecord } from "../models/plate"
import { CheckedQueueEntry, type QueueEntry, type QueueEntryRecord } from "../models/queue-entry"
import type { Readiness } from "../models/readiness"
import { plateReadiness, type ReadinessBooks } from "./plate-readiness"
import { slotLinesOfPlate } from "./slot-lines"

type Checklist = Pick<
	QueueEntry,
	"plateWashed" | "rightPlateOn" | "levelingOn" | "firstLayerWatched"
>

// What a run starts with, and what an entry goes back to when it has to be run again.
export const untickedRun: Checklist = {
	plateWashed: false,
	rightPlateOn: false,
	levelingOn: false,
	firstLayerWatched: false,
}

export const isReadyToStart = (
	entry: Pick<
		QueueEntry,
		"plateId" | "printAnyway" | "plateWashed" | "rightPlateOn" | "levelingOn"
	>,
	readiness: Option.Option<Readiness>,
): boolean =>
	(Option.isNone(entry.plateId) ||
		entry.printAnyway ||
		Option.exists(readiness, ({ ready }) => ready)) &&
	entry.plateWashed &&
	entry.rightPlateOn &&
	entry.levelingOn

export const checkEntry = (
	entry: QueueEntryRecord,
	readiness: Option.Option<Readiness>,
	slotLines: CheckedQueueEntry["slotLines"] = [],
): CheckedQueueEntry =>
	new CheckedQueueEntry({
		...entry,
		readiness,
		readyToStart: isReadyToStart(entry, readiness),
		slotLines,
	})

// Works out each entry's readiness from its plate and purpose.
export const checkEntries = (
	entries: ReadonlyArray<QueueEntryRecord>,
	plates: ReadonlyArray<PlateRecord>,
	books: ReadinessBooks,
): ReadonlyArray<CheckedQueueEntry> => {
	const byId = new Map(plates.map((plate) => [plate.id, plate]))

	return entries.map((entry) => {
		const plate = Option.flatMap(entry.plateId, (id) => Option.fromUndefinedOr(byId.get(id)))

		return checkEntry(
			entry,
			Option.map(plate, (found) => plateReadiness(found, books, Option.some(entry.purpose))),
			Option.match(plate, {
				onNone: () => [],
				onSome: (found) =>
					slotLinesOfPlate(found.filaments, {
						slots: books.slots,
						spools: books.spools,
						filaments: books.filaments,
					}),
			}),
		)
	})
}
