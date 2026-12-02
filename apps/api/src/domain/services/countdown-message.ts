import { DateTime, Option } from "effect"
import type { AlertMessage } from "../models/alert"
import type { PrinterReading } from "../models/live-printer-status"

// The printer and its owner are in Japan, whatever time zone the server's own clock is set to.
const home = DateTime.zoneMakeNamedUnsafe("Asia/Tokyo")

const clock = (at: Date) => {
	const { hour, minute } = DateTime.toParts(DateTime.setZone(DateTime.makeUnsafe(at), home))

	return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`
}

const duration = (minutes: number) => {
	const hours = Math.floor(minutes / 60)

	return hours === 0 ? `${minutes} min` : `${hours} h ${minutes % 60} min`
}

// How long without a report before the notification says so instead of counting on.
export const staleAfterMinutes = 3

// None when the print has nothing to count: no minutes left are known, or the printer is not printing.
export const countdownMessage = (
	reading: PrinterReading,
	now: Date,
): Option.Option<AlertMessage> => {
	const plate = Option.getOrElse(reading.plate, () => "A print")
	const percent = Option.match(reading.progressPercent, {
		onNone: () => "",
		onSome: (done) => ` · ${done}%`,
	})

	if (reading.state === "paused") {
		return Option.some({
			title: `${plate} · paused${percent}`,
			body: "The print is paused.",
			path: "/",
		})
	}

	if (reading.state !== "printing") return Option.none()

	return Option.map(reading.remainingMinutes, (minutes) => ({
		title: `${plate}${percent}`,
		body: `${duration(minutes)} left · done at ${clock(new Date(now.getTime() + minutes * 60_000))}`,
		path: "/",
	}))
}

export const staleMessage = (reading: PrinterReading): AlertMessage => ({
	title: `${Option.getOrElse(reading.plate, () => "A print")} · no report`,
	body: Option.match(reading.updatedAt, {
		onNone: () => "No report from the printer.",
		onSome: (at) => `No report from the printer since ${clock(at)}.`,
	}),
	path: "/",
})
