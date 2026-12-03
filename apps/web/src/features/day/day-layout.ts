import {
	addDays,
	addHours,
	differenceInHours,
	differenceInMinutes,
	parseISO,
	startOfHour,
} from "date-fns"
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
	// The share of the block's width before now, in percent, which is printed already.
	readonly donePercent: number
}

export interface DuePin {
	readonly dueOn: string
	readonly leftPercent: number
	readonly overdue: boolean
	readonly late: boolean
}

// The window reaches back to the start of the plate printing now, so the strip shows how far it has come.
export const dayWindow = (now: Date, entries: ReadonlyArray<QueueEntry> = []): DayWindow => {
	const end = addHours(startOfHour(now), windowHours)
	const printingStart = entries
		.filter((entry) => entry.status === "printing" && entry.estimatedFinishAt > now)
		.map((entry) => entry.estimatedStartAt)
		.reduce((earliest, start) => (start < earliest ? start : earliest), now)

	return { start: startOfHour(printingStart), end }
}

export const percentOf = (window: DayWindow, moment: Date) =>
	(differenceInMinutes(moment, window.start) / differenceInMinutes(window.end, window.start)) * 100

const clamp = (value: number) => Math.min(100, Math.max(0, value))

export const layoutBlocks = (
	entries: ReadonlyArray<QueueEntry>,
	window: DayWindow,
	now: Date,
): ReadonlyArray<DayBlock> =>
	entries.flatMap((entry, index) => {
		const startsAt = entry.estimatedStartAt

		if (startsAt >= window.end || entry.estimatedFinishAt < window.start) return []

		const left = clamp(percentOf(window, startsAt))
		const right = clamp(percentOf(window, entry.estimatedFinishAt))
		const done = Math.min(right, Math.max(left, clamp(percentOf(window, now)))) - left

		return [
			{
				entry,
				number: index + 1,
				startsAt,
				leftPercent: left,
				widthPercent: right - left,
				donePercent: right > left ? (done / (right - left)) * 100 : 0,
			},
		]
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
	Array.from(
		{ length: Math.floor(differenceInHours(window.end, window.start) / everyHours) + 1 },
		(_, index) => addHours(window.start, index * everyHours),
	)
