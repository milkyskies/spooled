import { QueueEntry, type RunChange, type RunTick } from "@/models/queue-entry"

export interface RunTickRow {
	readonly tick: RunTick
	readonly label: string
}

const beforePrinting: ReadonlyArray<RunTickRow> = [
	{ tick: "plateWashed", label: "Plate washed" },
	{ tick: "rightPlateOn", label: "Right plate on" },
	{ tick: "levelingOn", label: "Leveling on" },
]

const whilePrinting: RunTickRow = { tick: "firstLayerWatched", label: "First layer watched" }

export const runTicks = (entry: Pick<QueueEntry, "status">): ReadonlyArray<RunTickRow> =>
	entry.status === "printing" ? [...beforePrinting, whilePrinting] : beforePrinting

export const countTicked = (entry: QueueEntry) =>
	runTicks(entry).filter((row) => entry[row.tick]).length

// The run at the front of the queue, and one on the printer wherever it stands.
export const opensTicks = (entry: Pick<QueueEntry, "status">, numberInQueue: number) =>
	numberInQueue === 1 || entry.status === "printing"

// Shows changes the server has not answered yet. A later change of the same field wins. Only the server says that a run is ready to start, so a change can take that away before its answer but not give it.
export const withRunChanges = (
	entry: QueueEntry,
	changes: ReadonlyArray<RunChange>,
): QueueEntry => {
	if (changes.length === 0) return entry

	const merged: Partial<RunChange> = {}

	for (const change of changes) Object.assign(merged, change)

	return new QueueEntry({
		...entry,
		...merged,
		readyToStart: entry.readyToStart && !Object.values(merged).includes(false),
	})
}
