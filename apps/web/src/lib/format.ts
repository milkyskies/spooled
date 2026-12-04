import { differenceInSeconds, format, isSameDay, parseISO } from "date-fns"

export const todayIso = (now: Date = new Date()) => format(now, "yyyy-MM-dd")

export const formatMinutes = (minutes: number) => {
	const hours = Math.floor(minutes / 60)
	const rest = minutes % 60

	if (hours === 0) return `${rest} m`

	return `${hours} h ${rest.toString().padStart(2, "0")} m`
}

export const formatDay = (isoDate: string) => format(parseISO(isoDate), "EEE d MMM")

export const formatDate = (isoDate: string) => format(parseISO(isoDate), "d MMM")

export const formatDateOf = (moment: Date) => format(moment, "d MMM")

export const formatClock = (moment: Date, now: Date = new Date()) =>
	isSameDay(moment, now) ? format(moment, "HH:mm") : format(moment, "EEE HH:mm")

export const formatAge = (moment: Date, now: Date = new Date()) => {
	const seconds = Math.max(0, differenceInSeconds(now, moment))

	if (seconds < 60) return `${seconds} s ago`
	if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`

	return formatClock(moment, now)
}

const yen = new Intl.NumberFormat("ja-JP", { style: "currency", currency: "JPY" })

export const formatYen = (amount: number) => yen.format(amount)

export const yenOrUnknown = (amount: number | undefined) =>
	amount === undefined ? "Unknown" : formatYen(amount)

const wholeHundredths = new Intl.NumberFormat("en", { maximumFractionDigits: 2 })

export const formatGrams = (grams: number) => `${wholeHundredths.format(grams)} g`

// Swedish writes a date as yyyy-MM-dd.
const japanDayFormat = new Intl.DateTimeFormat("sv-SE", {
	timeZone: "Asia/Tokyo",
	dateStyle: "short",
})

const japanClockFormat = new Intl.DateTimeFormat("sv-SE", {
	timeZone: "Asia/Tokyo",
	timeStyle: "short",
})

export const japanDay = (moment: Date) => japanDayFormat.format(moment)

export const japanClock = (moment: Date) => japanClockFormat.format(moment)

// What a datetime-local input holds.
export const japanInput = (moment: Date) => `${japanDay(moment)}T${japanClock(moment)}`

export const formatDayOfYear = (isoDate: string) => format(parseISO(isoDate), "EEE d MMM yyyy")

const japanWeekdayFormat = new Intl.DateTimeFormat("en-GB", {
	timeZone: "Asia/Tokyo",
	weekday: "short",
})

// The clock time in Japan, with the weekday when the moment falls on another Japan day than now.
export const formatJapanClock = (moment: Date, now: Date = new Date()) =>
	japanDay(moment) === japanDay(now)
		? japanClock(moment)
		: `${japanWeekdayFormat.format(moment)} ${japanClock(moment)}`
