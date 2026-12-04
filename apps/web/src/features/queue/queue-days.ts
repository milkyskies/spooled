import { japanDay } from "@/lib/format"
import type { QueueEntry, QueuePin } from "@/models/queue-entry"

export interface QueueDay {
	// The day in Japan on which the runs are planned to start.
	readonly startsOn: string
	readonly entries: ReadonlyArray<QueueEntry>
}

// The API lists the queue in the order it prints, so a new day starts where the planned start crosses midnight in Japan.
export const groupByStartDay = (entries: ReadonlyArray<QueueEntry>): ReadonlyArray<QueueDay> =>
	entries.reduce<Array<QueueDay>>((days, entry) => {
		const startsOn = japanDay(entry.estimatedStartAt)
		const last = days.at(-1)

		if (last && last.startsOn === startsOn) {
			days[days.length - 1] = { startsOn, entries: [...last.entries, entry] }

			return days
		}

		days.push({ startsOn, entries: [entry] })

		return days
	}, [])

export interface PinChange {
	readonly id: string
	readonly pin: QueuePin
}

// A drag pins the run to its new place in the whole queue. Places count from 1 behind the run on the printer, which is why the waiting runs of the earlier days are passed in.
export const pinAfterMove = (
	entries: ReadonlyArray<QueueEntry>,
	waitingBefore: number,
	fromIndex: number,
	toIndex: number,
): PinChange | undefined => {
	const moved = entries[fromIndex]

	if (!moved || fromIndex === toIndex) return undefined

	const ahead = entries
		.filter((_, index) => index !== fromIndex)
		.slice(0, toIndex)
		.filter((entry) => entry.status !== "printing").length

	return { id: moved.id, pin: { kind: "place", place: waitingBefore + ahead + 1 } }
}

// The plate on the printer can sort after the plates that follow it, so the queue clears when the last finish falls, not at the last entry.
export const queueClearsAt = (entries: ReadonlyArray<QueueEntry>): Date | undefined =>
	entries.reduce<Date | undefined>(
		(latest, entry) =>
			latest === undefined || entry.estimatedFinishAt > latest ? entry.estimatedFinishAt : latest,
		undefined,
	)

// The element id of a run's row or card, so the day strip can point at it.
export const queueRunId = (id: string) => `queue-run-${id}`
