import { Data, Equal, Option } from "effect"
import type { PrinterReading } from "../models/live-printer-status"
import { type PrintReport, printReportOf } from "../models/print-report"

// A stored report is at most this old while the printer reports a print, so the minutes left are counted from a recent moment.
const refreshMs = 60_000

export type PrintReportChange = Data.TaggedEnum<{
	Keep: object
	Save: { readonly report: PrintReport }
	Clear: object
}>
export const PrintReportChange = Data.taggedEnum<PrintReportChange>()

const sameContent = (a: PrintReport, b: PrintReport) =>
	a.state === b.state &&
	Equal.equals(a.plate, b.plate) &&
	Equal.equals(
		Option.map(a.startedAt, (at) => at.getTime()),
		Option.map(b.startedAt, (at) => at.getTime()),
	) &&
	Equal.equals(a.remainingMinutes, b.remainingMinutes) &&
	Equal.equals(a.progressPercent, b.progressPercent)

// An offline printer may still be printing, so the stored report stays until the printer reports something else.
export const printReportChange = (
	stored: Option.Option<PrintReport>,
	reading: PrinterReading,
	now: Date,
): PrintReportChange => {
	if (reading.state === "offline") return PrintReportChange.Keep()

	return Option.match(printReportOf(reading, now), {
		onNone: () => (Option.isSome(stored) ? PrintReportChange.Clear() : PrintReportChange.Keep()),
		onSome: (report) => {
			const isFresh = Option.exists(
				stored,
				(last) =>
					sameContent(last, report) &&
					report.reportedAt.getTime() - last.reportedAt.getTime() < refreshMs,
			)

			return isFresh ? PrintReportChange.Keep() : PrintReportChange.Save({ report })
		},
	})
}
