import type { AlertEvent, AlertStatus, QuietHours } from "@/models/alert"

export const alertEvents = [
	"printFinished",
	"printFailed",
	"printerProblem",
	"printerLost",
	"upkeepDue",
	"filamentShort",
	"printCountdown",
	"slotMismatch",
	"amsHumidity",
] as const satisfies ReadonlyArray<AlertEvent>

export const eventLabels: Record<AlertEvent, string> = {
	printFinished: "A print finished",
	printFailed: "A print failed or was cancelled",
	printerProblem: "The printer stopped on a problem",
	printerLost: "The printer was lost during a print, after 5 minutes",
	upkeepDue: "Upkeep is due, from print hours",
	filamentShort: "A print starts on a spool that holds less than the plate needs",
	printCountdown:
		"A print runs: keep the time left on the lock screen, changed every minute and without a sound",
	slotMismatch: "A spool does not match what the printer reports for its slot",
	amsHumidity: "An AMS stays above its humidity limit for 15 minutes",
}

// True for a status the owner has to notice in the list.
export const statusFailed: Record<AlertStatus, boolean> = {
	waiting: false,
	held: false,
	sending: false,
	retrying: true,
	delivered: false,
	partlyDelivered: true,
	notDelivered: true,
}

export const firstQuietHours: QuietHours = { start: "23:00", end: "07:00" }

export const quietHoursProblem = ({ start, end }: QuietHours) => {
	if (!start || !end) return "Enter a start and an end."

	if (start === end) return "The start and the end must differ."

	return undefined
}
