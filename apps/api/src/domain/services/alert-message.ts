import { Array as Arr, Option } from "effect"
import { type AlertMessage, AlertSubject } from "../models/alert"
import type { PrintOutcome } from "../models/print-job"

// A push message holds a few kilobytes, so a long summary names only its first alerts.
const summaryLines = 6

// The code as the printer's screen writes it, such as 0300-8004.
export const printerCode = (code: number) => {
	const digits = (code >>> 0).toString(16).toUpperCase().padStart(8, "0")

	return `${digits.slice(0, 4)}-${digits.slice(4)}`
}

const duration = (minutes: number) => {
	const hours = Math.floor(minutes / 60)

	if (hours === 0) return `${minutes} min`

	return `${hours} h ${minutes % 60} min`
}

// Slots call the units ams1 and amsht1, and the owner calls them AMS 1 and AMS HT 1.
export const unitWords = (unit: string) =>
	unit.startsWith("amsht") ? `AMS HT ${unit.slice(5)}` : `AMS ${unit.slice(3)}`

const ended: Record<PrintOutcome, string> = {
	success: "finished",
	failed: "failed",
	cancelled: "cancelled",
}

const titled = (plate: Option.Option<string>, what: string) =>
	`${Option.getOrElse(plate, () => "A print")} ${what}`

const printEnded = ({
	plate,
	outcome,
	minutes,
	progressPercent,
	reportedLate,
	recorded,
}: Extract<AlertSubject, { _tag: "PrintEnded" }>): AlertMessage => {
	const stoppedAt = progressPercent.pipe(
		Option.filter(() => outcome !== "success"),
		Option.map((percent) => `stopped at ${Math.round(percent)}%`),
	)
	const grams = Option.flatMap(recorded, (job) =>
		Option.map(job.grams, (used) => {
			const rounded = `${Math.round(used * 10) / 10} g`

			return job.gramsEstimated ? `about ${rounded}` : rounded
		}),
	)
	const facts = Arr.getSomes([
		stoppedAt,
		Option.map(minutes, duration),
		grams,
		reportedLate ? Option.some("reported late") : Option.none(),
	])

	return {
		title: titled(plate, ended[outcome]),
		body: facts.length > 0 ? facts.join(" · ") : "Open spooled to see the print",
		path: Option.match(recorded, {
			onNone: () => "/prints",
			// Opening the page records nothing, so a preview of the link cannot answer for the owner.
			onSome: (job) =>
				outcome === "success" && Option.isSome(job.answerToken)
					? `/prints/${job.printJobId}/answer?token=${encodeURIComponent(job.answerToken.value)}`
					: `/prints/${job.printJobId}`,
		}),
	}
}

const summary = (alerts: ReadonlyArray<AlertMessage>): AlertMessage => {
	const [first] = alerts

	if (alerts.length === 1 && first !== undefined) {
		return { ...first, title: `While it was quiet: ${first.title}` }
	}

	const listed = alerts.slice(0, summaryLines).map((alert) => alert.title)
	const rest = alerts.length - listed.length
	const more = rest > 0 ? [`and ${rest} more`] : []

	return {
		title: `While it was quiet: ${alerts.length} alerts`,
		body: [...listed, ...more].join("\n"),
		path: "/settings",
	}
}

export const alertMessage = (subject: AlertSubject): AlertMessage =>
	AlertSubject.match(subject, {
		PrintEnded: printEnded,
		PrinterProblem: ({ plate, code, text }) => ({
			title: "Printer stopped on a problem",
			body: Arr.getSomes([
				plate,
				Option.some(
					Option.match(text, {
						onNone: () => `printer code ${printerCode(code)}`,
						onSome: (sentence) => `${sentence} (${printerCode(code)})`,
					}),
				),
			]).join(" · "),
			path: "/",
		}),
		PrinterLost: ({ plate }) => ({
			title: "Printer lost during a print",
			body: Arr.getSomes([plate, Option.some("no report for 5 minutes")]).join(" · "),
			path: "/",
		}),
		UpkeepDue: ({ taskName, ownerName }) => ({
			title: `${taskName} is due`,
			body: `${ownerName} has printed up to the interval.`,
			path: "/tools",
		}),
		FilamentShort: ({ plate, lines }) => ({
			title: titled(plate, "may run out of filament"),
			body: lines.join("\n"),
			path: "/",
		}),
		SlotMismatch: ({ lines }) => ({
			title: "A spool does not match its slot",
			body: lines.join("\n"),
			path: "/",
		}),
		AmsHumidityHigh: ({ unit, percent, limit, minutes }) => ({
			title: `${unitWords(unit)} is damp`,
			body: `${percent}% humidity for ${duration(minutes)}, above the limit of ${limit}%`,
			path: "/",
		}),
		StudioControlMissing: ({ message }) => ({
			title: "Bambu Studio changed under the driver",
			body: `${message}. The Studio driver needs a fix before it can press this again.`,
			path: "/",
		}),
		Summary: ({ alerts }) => summary(alerts),
		Test: () => ({
			title: "spooled test alert",
			body: "Alerts reach this phone.",
			path: "/settings",
		}),
	})
