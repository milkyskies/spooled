import { Option, Schema } from "effect"

export const ClockTime = Schema.String.check(
	Schema.isPattern(/^([01]\d|2[0-3]):[0-5]\d$/u, { expected: "a time of day such as 23:00" }),
)
export type ClockTime = typeof ClockTime.Type

// The hours in Japan time in which no alert is sent. An end before the start runs over midnight.
export const QuietHours = Schema.Struct({ start: ClockTime, end: ClockTime }).check(
	Schema.makeFilter(({ start, end }) => start !== end, {
		expected: "a start and an end that differ",
	}),
)
export type QuietHours = typeof QuietHours.Type

export class AlertSettings extends Schema.Class<AlertSettings>("AlertSettings")({
	printFinished: Schema.Boolean,
	printFailed: Schema.Boolean,
	printerProblem: Schema.Boolean,
	printerLost: Schema.Boolean,
	// Off until the owner has chosen the intervals worth being told about.
	upkeepDue: Schema.Boolean,
	// Null when quiet hours are off.
	quietHours: Schema.OptionFromNullOr(QuietHours),
}) {}

export const AlertEvent = Schema.Literals([
	"printFinished",
	"printFailed",
	"printerProblem",
	"printerLost",
	"upkeepDue",
])
export type AlertEvent = typeof AlertEvent.Type

export const defaultAlertSettings = new AlertSettings({
	printFinished: true,
	printFailed: true,
	printerProblem: true,
	printerLost: true,
	upkeepDue: false,
	quietHours: Option.none(),
})
