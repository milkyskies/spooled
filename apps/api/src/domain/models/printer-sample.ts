import { Schema } from "effect"

const degrees = Schema.OptionFromNullOr(Schema.Finite)

// The heaters at one minute, as the printer last reported them. A heater the printer never reported is None, not zero.
export class PrinterSample extends Schema.Class<PrinterSample>("PrinterSample")({
	at: Schema.Date,
	nozzle: degrees,
	nozzleTarget: degrees,
	bed: degrees,
	bedTarget: degrees,
	chamber: degrees,
}) {}

// The hours of history a chart can show, which the server reduces to a few hundred points. A query string carries them as text.
export const HistoryHours = Schema.FiniteFromString.check(
	Schema.isInt(),
	Schema.isBetween({ minimum: 1, maximum: 168 }),
)

export class PrinterHistory extends Schema.Class<PrinterHistory>("PrinterHistory")({
	hours: Schema.Int,
	// A gap longer than this between two points is a time with no report, which a chart draws as a break.
	bucketMinutes: Schema.Int,
	points: Schema.Array(PrinterSample),
}) {}
