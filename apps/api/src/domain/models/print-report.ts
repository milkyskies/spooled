import { Option, Schema } from "effect"
import type { PrinterReading } from "./live-printer-status"

export const ReportedPrintState = Schema.Literals(["printing", "paused"])
export type ReportedPrintState = typeof ReportedPrintState.Type

// What the printer last said about the print on it. It is stored, so a restart or a dropped connection keeps the queue's times.
export class PrintReport extends Schema.Class<PrintReport>("PrintReport")({
	state: ReportedPrintState,
	plate: Schema.OptionFromNullOr(Schema.String),
	startedAt: Schema.OptionFromNullOr(Schema.Date),
	remainingMinutes: Schema.OptionFromNullOr(Schema.Int),
	progressPercent: Schema.OptionFromNullOr(Schema.Int),
	reportedAt: Schema.Date,
}) {}

export const printReportOf = (reading: PrinterReading, now: Date): Option.Option<PrintReport> => {
	const { state } = reading

	if (state !== "printing" && state !== "paused") return Option.none()

	return Option.some(
		new PrintReport({
			state,
			plate: reading.plate,
			startedAt: reading.startedAt,
			remainingMinutes: reading.remainingMinutes,
			progressPercent: reading.progressPercent,
			reportedAt: Option.getOrElse(reading.updatedAt, () => now),
		}),
	)
}
