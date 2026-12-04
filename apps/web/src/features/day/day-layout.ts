import {
	addDays,
	addHours,
	addMinutes,
	differenceInHours,
	differenceInMinutes,
	max,
	min,
	parseISO,
	startOfHour,
	subHours,
} from "date-fns"
import { japanDay } from "@/lib/format"
import type { PrintOutcome } from "@/models/print-job"
import type { OutsidePrint } from "@/models/queue-day"
import type { QueueEntry } from "@/models/queue-entry"

export const windowHours = 48

// How far back the strip shows prints that have finished.
export const printedHours = 6

// A print that finished, as the strip draws it before the queue.
export interface PrintedRun {
	readonly id: string
	readonly title: string
	readonly plateId: string | undefined
	readonly designSlug: string | undefined
	readonly startedAt: Date
	readonly finishedAt: Date
	readonly outcome: PrintOutcome
}

export interface PrintedBlock {
	readonly run: PrintedRun
	readonly leftPercent: number
	readonly widthPercent: number
}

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

export const recentlyPrinted = (runs: ReadonlyArray<PrintedRun>, now: Date) =>
	runs.filter((run) => run.finishedAt > subHours(now, printedHours) && run.finishedAt <= now)

// The window reaches back to the start of the plate printing now, so the strip shows how far it has come, and to the prints of the last few hours, so it shows what printed.
// The print on the printer reaches back to its start, whether a queued run stands for it or it came from Studio.
export const dayWindow = (
	now: Date,
	entries: ReadonlyArray<QueueEntry> = [],
	printed: ReadonlyArray<PrintedRun> = [],
	outsidePrint?: OutsidePrint,
): DayWindow => {
	const end = addHours(startOfHour(now), windowHours)
	const printingStarts = [
		...entries
			.filter((entry) => entry.status === "printing" && entry.estimatedFinishAt > now)
			.map((entry) => entry.estimatedStartAt),
		...(outsidePrint ? [outsidePrint.startedAt] : []),
	]
	const lookBack = subHours(now, printedHours)
	const printedStarts = recentlyPrinted(printed, now).map((run) => max([run.startedAt, lookBack]))

	return { start: startOfHour(min([now, ...printingStarts, ...printedStarts])), end }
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

export interface OutsideBlock {
	readonly print: OutsidePrint
	readonly leftPercent: number
	readonly widthPercent: number
	readonly donePercent: number
}

export const layoutOutsidePrint = (
	print: OutsidePrint | undefined,
	window: DayWindow,
	now: Date,
): OutsideBlock | undefined => {
	if (!print) return undefined

	const left = clamp(percentOf(window, print.startedAt))
	const right = clamp(percentOf(window, print.endsAt))
	const done = Math.min(right, Math.max(left, clamp(percentOf(window, now)))) - left

	return {
		print,
		leftPercent: left,
		widthPercent: right - left,
		donePercent: right > left ? (done / (right - left)) * 100 : 0,
	}
}

export const layoutPrinted = (
	runs: ReadonlyArray<PrintedRun>,
	window: DayWindow,
): ReadonlyArray<PrintedBlock> =>
	runs.flatMap((run) => {
		if (run.finishedAt <= window.start || run.startedAt >= window.end) return []

		const left = clamp(percentOf(window, run.startedAt))
		const right = clamp(percentOf(window, run.finishedAt))

		return [{ run, leftPercent: left, widthPercent: right - left }]
	})

export interface TimeSpan {
	readonly startAt: Date
	readonly endAt: Date
}

export interface SpanBlock {
	readonly span: TimeSpan
	readonly leftPercent: number
	readonly widthPercent: number
}

const japanClockOn = (day: string, clock: string) => new Date(`${day}T${clock}:00+09:00`)

// The night outside the owner's hours, when the owner is away and no run starts. Both hours are HH:mm in Japan time, and an end before the start runs over midnight.
export const awaySpans = (
	window: DayWindow,
	hoursStart: string,
	hoursEnd: string,
): ReadonlyArray<TimeSpan> => {
	if (hoursStart === hoursEnd) return []

	const days = Array.from(
		{ length: differenceInHours(window.end, window.start) / 24 + 3 },
		(_, index) => japanDay(addDays(window.start, index - 1)),
	)
	const spans = days.map((day, index) => {
		const awayFrom = japanClockOn(day, hoursEnd)
		const backOn = hoursStart > hoursEnd ? day : (days[index + 1] ?? day)

		return { startAt: awayFrom, endAt: japanClockOn(backOn, hoursStart) }
	})

	return spans.flatMap((span) => {
		const startAt = max([span.startAt, window.start])
		const endAt = min([span.endAt, window.end])

		return endAt > startAt ? [{ startAt, endAt }] : []
	})
}

export const layoutSpans = (
	spans: ReadonlyArray<TimeSpan>,
	window: DayWindow,
): ReadonlyArray<SpanBlock> =>
	spans.flatMap((span) => {
		if (span.endAt <= window.start || span.startAt >= window.end) return []

		const left = clamp(percentOf(window, span.startAt))
		const right = clamp(percentOf(window, span.endAt))

		return [{ span, leftPercent: left, widthPercent: right - left }]
	})

export const momentAt = (window: DayWindow, percent: number) =>
	addMinutes(window.start, (differenceInMinutes(window.end, window.start) * percent) / 100)

const quarterMs = 15 * 60_000

export const snapToQuarter = (moment: Date) =>
	new Date(Math.round(moment.getTime() / quarterMs) * quarterMs)
