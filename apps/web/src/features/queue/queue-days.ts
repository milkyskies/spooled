import type { QueueEntry } from "@/models/queue-entry"
import type { PriorityChange } from "@/services/api/queue/use-reorder-queue"

export interface QueueDay {
	readonly dueOn: string | undefined
	readonly entries: ReadonlyArray<QueueEntry>
}

// The API orders the queue by due date before priority, so a drag can only reorder entries that share a due date.
export const groupByDueDay = (entries: ReadonlyArray<QueueEntry>): ReadonlyArray<QueueDay> =>
	entries.reduce<Array<QueueDay>>((days, entry) => {
		const last = days.at(-1)

		if (last && last.dueOn === entry.dueOn) {
			days[days.length - 1] = { dueOn: last.dueOn, entries: [...last.entries, entry] }

			return days
		}

		days.push({ dueOn: entry.dueOn, entries: [entry] })

		return days
	}, [])

export const prioritiesAfterMove = (
	entries: ReadonlyArray<QueueEntry>,
	fromIndex: number,
	toIndex: number,
): ReadonlyArray<PriorityChange> => {
	const moved = entries[fromIndex]

	if (!moved || fromIndex === toIndex) return []

	const reordered = entries.filter((_, index) => index !== fromIndex)
	reordered.splice(toIndex, 0, moved)

	return reordered
		.map((entry, index) => ({ entry, priority: reordered.length - 1 - index }))
		.filter((item) => item.entry.priority !== item.priority)
		.map((item) => ({ id: item.entry.id, priority: item.priority }))
}

// The plate on the printer can sort after the plates that follow it, so the queue clears when the last finish falls, not at the last entry.
export const queueClearsAt = (entries: ReadonlyArray<QueueEntry>): Date | undefined =>
	entries.reduce<Date | undefined>(
		(latest, entry) =>
			latest === undefined || entry.estimatedFinishAt > latest ? entry.estimatedFinishAt : latest,
		undefined,
	)
