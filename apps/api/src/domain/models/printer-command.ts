import { Schema } from "effect"
import { DriverFailure } from "./driver-failure"
import { FanName, FanPercent, HeaterName, SpeedLevel, TargetC } from "./printer-setting"

export const PrintButtonKind = Schema.Literals(["pause", "resume", "stop"])
export type PrintButtonKind = typeof PrintButtonKind.Type

export const PrinterCommandState = Schema.Literals(["pending", "confirmed", "failed"])
export type PrinterCommandState = typeof PrinterCommandState.Type

export const PrintButtonOrder = Schema.Struct({ kind: PrintButtonKind })

export const SpeedOrder = Schema.Struct({ kind: Schema.Literal("speed"), level: SpeedLevel })

export const LightOrder = Schema.Struct({ kind: Schema.Literal("light"), on: Schema.Boolean })

export const TemperatureOrder = Schema.Struct({
	kind: Schema.Literal("temperature"),
	heater: HeaterName,
	targetC: TargetC,
})

export const FanOrder = Schema.Struct({
	kind: Schema.Literal("fan"),
	fan: FanName,
	percent: FanPercent,
})

// What the owner or an assistant asked the printer to do.
export const PrinterOrder = Schema.Union([
	PrintButtonOrder,
	SpeedOrder,
	LightOrder,
	TemperatureOrder,
	FanOrder,
]).annotate({
	description:
		'The command: { kind: "pause" | "resume" | "stop" }, { kind: "speed", level }, { kind: "light", on }, { kind: "temperature", heater, targetC } or { kind: "fan", fan, percent }.',
})
export type PrinterOrder = typeof PrinterOrder.Type

// A command stays pending until a printer report shows its effect, and fails when the driver refuses it or no report shows the effect in time.
export class PrinterCommand extends Schema.Class<PrinterCommand>("PrinterCommand")({
	id: Schema.String,
	order: PrinterOrder,
	state: PrinterCommandState,
	error: Schema.OptionFromNullOr(DriverFailure).annotate({
		description:
			"Why the command failed, whether to send it again, and what to fix first. Null unless failed.",
	}),
	requestedAt: Schema.Date,
	settledAt: Schema.OptionFromNullOr(Schema.Date),
}) {}

export class PrinterControlStatus extends Schema.Class<PrinterControlStatus>(
	"PrinterControlStatus",
)({
	setUp: Schema.Boolean.annotate({
		description: "False when the server has no Studio driver to send commands through.",
	}),
	command: Schema.OptionFromNullOr(PrinterCommand).annotate({
		description: "The latest command since the server started, pending or settled.",
	}),
}) {}

export class PrinterControlNotSetUp extends Schema.TaggedError<PrinterControlNotSetUp>()(
	"PrinterControlNotSetUp",
	{},
) {
	readonly category = "unavailable"
	readonly retry = "after-fix"
	readonly fix = "Set STUDIO_DRIVER_URL on the server to the Studio driver on the Mac"

	override get message() {
		return "Printer control is not set up"
	}
}

export class PrinterCommandWaiting extends Schema.TaggedError<PrinterCommandWaiting>()(
	"PrinterCommandWaiting",
	{},
) {
	readonly category = "conflict"
	readonly retry = "safe"
	readonly fix = "Wait a few seconds for the earlier command to settle"

	override get message() {
		return "Another command is still waiting for the printer"
	}
}

export class PrinterCommandNotAllowed extends Schema.TaggedError<PrinterCommandNotAllowed>()(
	"PrinterCommandNotAllowed",
	{ reason: Schema.String },
) {
	readonly category = "conflict"
	readonly retry = "after-fix"

	override get message() {
		return this.reason
	}
}
