import { addDays, addHours, differenceInMinutes, parseISO, startOfHour } from "date-fns"
import type { QueueEntry } from "@/models/queue-entry"

export const windowHours = 48

export interface DayWindow {
	readonly start: Date
	readonly end: Date
}

export interface DayBlock {
	readonly entry: QueueEntry
	readonly number: number
	readonly startsAt: Date
	readonly leftPercent: number
	readonly widthPercent: number
}

export interface DuePin {
	readonly dueOn: string
	readonly leftPercent: number
	readonly overdue: boolean
	readonly late: boolean
}

export const dayWindow = (now: Date): DayWindow => {
	const start = startOfHour(now)

	return { start, end: addHours(start, windowHours) }
}

export const percentOf = (window: DayWindow, moment: Date) =>
	(differenceInMinutes(moment, window.start) / (windowHours * 60)) * 100

const clamp = (value: number) => Math.min(100, Math.max(0, value))

export const layoutBlocks = (
	entries: ReadonlyArray<QueueEntry>,
	window: DayWindow,
): ReadonlyArray<DayBlock> =>
	entries.flatMap((entry, index) => {
		const startsAt = new Date(entry.estimatedFinishAt.getTime() - (entry.minutes ?? 0) * 60_000)

		if (startsAt >= window.end || entry.estimatedFinishAt < window.start) return []

		const left = clamp(percentOf(window, startsAt))
		const right = clamp(percentOf(window, entry.estimatedFinishAt))

		return [{ entry, number: index + 1, startsAt, leftPercent: left, widthPercent: right - left }]
	})

// An entry finishing on its due day is in time, so the pin stands at the midnight that ends the day.
export const layoutPins = (
	entries: ReadonlyArray<QueueEntry>,
	window: DayWindow,
): ReadonlyArray<DuePin> => {
	const dates = [...new Set(entries.flatMap((entry) => (entry.dueOn ? [entry.dueOn] : [])))].sort()

	return dates.flatMap((dueOn) => {
		const deadline = addDays(parseISO(dueOn), 1)

		if (deadline > window.end) return []

		return [
			{
				dueOn,
				leftPercent: clamp(percentOf(window, deadline)),
				overdue: deadline <= window.start,
				late: entries.some((entry) => entry.dueOn === dueOn && entry.late),
			},
		]
	})
}

export const hourTicks = (window: DayWindow, everyHours: number): ReadonlyArray<Date> =>
	Array.from({ length: windowHours / everyHours + 1 }, (_, index) =>
		addHours(window.start, index * everyHours),
	)
