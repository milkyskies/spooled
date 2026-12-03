import { Option } from "effect"
import type { PrinterReading } from "../models/live-printer-status"
import type { QueueEntryId, QueueEntryRecord } from "../models/queue-entry"
import type { RunningPrint } from "../models/running-print"
import { startedAtOf } from "./print-tracker"

// The queue entry on the printer, placed in time by what the printer last reported.
export type RunOnPrinter = {
	readonly entryId: QueueEntryId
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

// An offline printer names no plate, so the entry the queue marks as printing stands for it.
const entryOf = (reading: PrinterReading, entries: ReadonlyArray<QueueEntryRecord>) =>
	reading.state === "offline"
		? Option.fromUndefinedOr(entries.find((entry) => entry.status === "printing"))
		: entryOnPrinter(reading, entries)

const addMinutes = (moment: Date, minutes: number) => new Date(moment.getTime() + minutes * 60_000)

const latest = (a: Date, b: Date) => (a > b ? a : b)

const earliest = (a: Date, b: Date) => (a < b ? a : b)

// The stored print's progress was last written when the stored print last changed, so its end is counted from then.
const endFromStoredProgress = (print: RunningPrint, minutes: number) =>
	Option.map(print.run.progress, (percent) =>
		addMinutes(print.updatedAt, minutes * (1 - Math.min(100, Math.max(0, percent)) / 100)),
	)

export const runOnPrinter = ({
	reading,
	entries,
	running,
	now,
}: {
	readonly reading: PrinterReading
	readonly entries: ReadonlyArray<QueueEntryRecord>
	// The print spooled stored as on the printer, which outlives a dropped connection.
	readonly running: Option.Option<RunningPrint>
	readonly now: Date
}): Option.Option<RunOnPrinter> =>
	Option.map(entryOf(reading, entries), (entry) => {
		const minutes = Option.getOrElse(entry.minutes, () => 0)
		const print = Option.filter(running, ({ run }) =>
			Option.exists(run.plateName, (name) => Option.contains(entry.plateName, name)),
		)
		const reportedLeft = isOnPrinter(reading) ? reading.remainingMinutes : Option.none()
		const storedStart = Option.map(print, ({ run }) => startedAtOf(run))
		const knownStart = Option.orElse(reading.startedAt, () => storedStart)
		const endsAt = Option.match(reportedLeft, {
			onSome: (left) => addMinutes(now, left),
			onNone: () =>
				Option.flatMap(print, (stored) => endFromStoredProgress(stored, minutes)).pipe(
					Option.orElse(() => Option.map(knownStart, (start) => addMinutes(start, minutes))),
					Option.map((end) => latest(end, now)),
					Option.getOrElse(() => addMinutes(now, minutes)),
				),
		})

		return {
			entryId: entry.id,
			startedAt: Option.getOrElse(knownStart, () => earliest(now, addMinutes(endsAt, -minutes))),
			endsAt,
			live: reading.state === "printing" && Option.isSome(reportedLeft),
		}
	})
