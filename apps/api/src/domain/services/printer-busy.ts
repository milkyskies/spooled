import { Option } from "effect"
import type { PrinterReading } from "../models/live-printer-status"
import { japanClock } from "./japan-date"

// A printer that has finished or failed rests there until the next print, so both count as free.
const isFree = (reading: Pick<PrinterReading, "state">) =>
	reading.state === "idle" || reading.state === "finished" || reading.state === "failed"

// Why no run can start on the printer now, or None when it is free. The start refuses with these words and the queue shows them beside its disabled Start, so the two never disagree.
export const printerBusy = (
	reading: Pick<PrinterReading, "state" | "remainingMinutes" | "updatedAt">,
): Option.Option<string> => {
	if (reading.state === "offline") return Option.some("Printer offline")

	if (isFree(reading)) return Option.none()

	if (reading.state === "paused") return Option.some("Printer busy, paused on another print")

	return Option.some(
		Option.match(Option.all([reading.updatedAt, reading.remainingMinutes]), {
			onNone: () => "Printer busy with another print",
			onSome: ([reportedAt, minutes]) =>
				`Printer busy until ${japanClock(new Date(reportedAt.getTime() + minutes * 60_000))}`,
		}),
	)
}
