import { Effect, Option, Schema } from "effect"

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

export const HumidityLimit = Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 99 }))
export type HumidityLimit = typeof HumidityLimit.Type

export class AlertSettings extends Schema.Class<AlertSettings>("AlertSettings")({
	printFinished: Schema.Boolean,
	printFailed: Schema.Boolean,
	printerProblem: Schema.Boolean,
	printerLost: Schema.Boolean,
	// Keeps the time left of a running print in a quiet notification, which the server replaces every minute. Settings saved before it existed read as off.
	printCountdown: Schema.Boolean.pipe(Schema.withDecodingDefaultKey(Effect.succeed(false))),
	// Off until the owner has chosen the intervals worth being told about.
	upkeepDue: Schema.Boolean,
	// Alerts stored before this one existed hold no value, and read as off.
	filamentShort: Schema.Boolean.pipe(Schema.withDecodingDefaultKey(Effect.succeed(false))),
	// Alerts stored before this one existed hold no value, and read as off.
	slotMismatch: Schema.Boolean.pipe(Schema.withDecodingDefaultKey(Effect.succeed(false))),
	// Alerts stored before this one existed hold no value, and read as off.
	amsHumidity: Schema.Boolean.pipe(Schema.withDecodingDefaultKey(Effect.succeed(false))),
	// The humidity percentage above which an AMS counts as wet. None means no limit, and the alert never fires.
	humidityLimitPercent: Schema.OptionFromNullOr(HumidityLimit).pipe(
		Schema.withDecodingDefaultKey(Effect.succeed(null)),
	),
	// Null when quiet hours are off.
	quietHours: Schema.OptionFromNullOr(QuietHours),
}) {}

export const AlertEvent = Schema.Literals([
	"printFinished",
	"printFailed",
	"printerProblem",
	"printerLost",
	"printCountdown",
	"upkeepDue",
	"filamentShort",
	"slotMismatch",
	"amsHumidity",
])
export type AlertEvent = typeof AlertEvent.Type

export const defaultAlertSettings = new AlertSettings({
	printFinished: true,
	printFailed: true,
	printerProblem: true,
	printerLost: true,
	printCountdown: false,
	upkeepDue: false,
	filamentShort: false,
	slotMismatch: false,
	amsHumidity: false,
	humidityLimitPercent: Option.none(),
	quietHours: Option.none(),
})
