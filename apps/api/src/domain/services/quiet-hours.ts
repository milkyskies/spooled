import { DateTime, Option } from "effect"
import type { ClockTime, QuietHours } from "../models/alert-settings"

// The printer and its owner are in Japan, whatever time zone the server's own clock is set to.
const home = DateTime.zoneMakeNamedUnsafe("Asia/Tokyo")

const minuteOf = (time: ClockTime) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3))

const minuteAtHome = (at: Date) => {
	const { hour, minute } = DateTime.toParts(DateTime.setZone(DateTime.makeUnsafe(at), home))

	return hour * 60 + minute
}

// The start belongs to the quiet hours and the end does not.
export const isQuiet = (quietHours: Option.Option<QuietHours>, at: Date): boolean =>
	Option.exists(quietHours, ({ start, end }) => {
		const now = minuteAtHome(at)
		const from = minuteOf(start)
		const to = minuteOf(end)

		if (from < to) return now >= from && now < to

		return now >= from || now < to
	})
