import { DateTime } from "effect"
import { CalendarDate } from "../models/values"

const japanOffsetMs = 9 * 60 * 60_000
const dayMs = 24 * 60 * 60_000

// The business and its marketplaces keep Japanese days, and Japan has no daylight saving time.
export const japanDate = (moment: Date): CalendarDate =>
	CalendarDate.make(
		DateTime.formatIsoDateUtc(DateTime.add(DateTime.fromDateUnsafe(moment), { hours: 9 })),
	)

// The minute of the day in Japan, from 0 at midnight to 1439.
export const japanMinuteOfDay = (moment: Date): number =>
	Math.floor(((((moment.getTime() + japanOffsetMs) % dayMs) + dayMs) % dayMs) / 60_000)

// The first moment at or after the given one when the clock in Japan reads the given minute of the day.
export const nextJapanClock = (from: Date, minuteOfDay: number): Date => {
	const local = from.getTime() + japanOffsetMs
	const midnight = local - (((local % dayMs) + dayMs) % dayMs)
	const sameDay = midnight + minuteOfDay * 60_000 - japanOffsetMs

	return new Date(sameDay >= from.getTime() ? sameDay : sameDay + dayMs)
}

// The time of day in Japan, written as HH:mm.
export const japanClock = (moment: Date): string => {
	const minute = japanMinuteOfDay(moment)

	return `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`
}
