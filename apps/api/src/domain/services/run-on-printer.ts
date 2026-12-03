import { Option } from "effect"
import type { PrinterReading } from "../models/live-printer-status"
import type { QueueEntryId, QueueEntryRecord } from "../models/queue-entry"
import type { RunningPrint } from "../models/running-print"
import { startedAtOf } from "./print-tracker"

// The print on the printer, placed in time by what the printer last reported. The queued plates wait for it whether or not it came from the queue.
export type RunOnPrinter = {
	// None for a print started in Studio or on the printer, which no queue entry stands for.
	readonly entryId: Option.Option<QueueEntryId>
	readonly startedAt: Date
	readonly endsAt: Date
	// False while the print is paused or the printer is not reporting, so the end moves once the print runs again.
	readonly live: boolean
}

const isOnPrinter = ({ state }: Pick<PrinterReading, "state">) =>
	state === "printing" || state === "paused"

// The printing entry whose plate the printer names.
export const entryOnPrinter = (
	reading: Pick<PrinterReading, "state" | "plate">,
	entries: ReadonlyArray<QueueEntryRecord>,
): Option.Option<QueueEntryRecord> => {
	if (!isOnPrinter(reading)) return Option.none()

	return Option.flatMap(reading.plate, (plate) =>
		Option.fromUndefinedOr(
			entries.find(
				(entry) => entry.status === "printing" && Option.contains(entry.plateName, plate),
			),
		),
	)
}

const addMinutes = (moment: Date, minutes: number) => new Date(moment.getTime() + minutes * 60_000)

const latest = (a: Date, b: Date) => (a > b ? a : b)

const earliest = (a: Date, b: Date) => (a < b ? a : b)

// The stored print's progress was last written when the stored print last changed, so its end is counted from then.
const endFromStoredProgress = (print: RunningPrint, minutes: number) =>
	Option.map(print.run.progress, (percent) =>
		addMinutes(print.updatedAt, minutes * (1 - Math.min(100, Math.max(0, percent)) / 100)),
	)

// A paused print does not count down, so its minutes left run from now. A print the printer stopped reporting kept printing, so they run from the report.
const endFromReport = (report: PrinterReading, left: number, now: Date) =>
	report.state === "paused"
		? addMinutes(now, left)
		: latest(
				addMinutes(
					Option.getOrElse(report.updatedAt, () => now),
					left,
				),
				now,
			)

export const runOnPrinter = ({
	reading,
	lastPrint,
	entries,
	running,
	now,
}: {
	readonly reading: PrinterReading
	// The last reading of a print on the printer, which outlives a dropped connection.
	readonly lastPrint: Option.Option<PrinterReading>
	readonly entries: ReadonlyArray<QueueEntryRecord>
	// The print spooled stored as on the printer, which outlives a restart.
	readonly running: Option.Option<RunningPrint>
	readonly now: Date
}): Option.Option<RunOnPrinter> => {
	const offline = reading.state === "offline"
	const report = isOnPrinter(reading)
		? Option.some(reading)
		: Option.filter(lastPrint, () => offline)
	// Without a report, an offline printer names no plate, so the entry the queue marks as printing stands for it.
	const entry = Option.match(report, {
		onSome: (shown) => entryOnPrinter(shown, entries),
		onNone: () =>
			offline
				? Option.fromUndefinedOr(entries.find((queued) => queued.status === "printing"))
				: Option.none(),
	})
	const plateName = Option.orElse(
		Option.flatMap(entry, ({ plateName }) => plateName),
		() => Option.flatMap(report, ({ plate }) => plate),
	)
	const print = Option.filter(running, ({ run }) =>
		Option.exists(run.plateName, (name) => Option.contains(plateName, name)),
	)
	const minutes = Option.map(entry, (queued) => Option.getOrElse(queued.minutes, () => 0))
	const knownStart = Option.flatMap(report, ({ startedAt }) => startedAt).pipe(
		Option.orElse(() => Option.map(print, ({ run }) => startedAtOf(run))),
	)
	const reportedLeft = Option.flatMap(report, (shown) =>
		Option.map(shown.remainingMinutes, (left) => endFromReport(shown, left, now)),
	)
	const endsAt = Option.orElse(reportedLeft, () =>
		Option.map(minutes, (total) =>
			Option.flatMap(print, (stored) => endFromStoredProgress(stored, total)).pipe(
				Option.orElse(() => Option.map(knownStart, (start) => addMinutes(start, total))),
				Option.map((end) => latest(end, now)),
				Option.getOrElse(() => addMinutes(now, total)),
			),
		),
	)

	// A print from outside the queue with no minutes left reported has no length to wait for.
	return Option.map(endsAt, (end) => ({
		entryId: Option.map(entry, ({ id }) => id),
		startedAt: Option.getOrElse(knownStart, () =>
			earliest(now, addMinutes(end, -Option.getOrElse(minutes, () => 0))),
		),
		endsAt: end,
		live: reading.state === "printing" && Option.isSome(reading.remainingMinutes),
	}))
}
