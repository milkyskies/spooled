import { Schema } from "effect"
import { DriverFailure } from "./driver-failure"
import { FanName, FanPercent, HeaterName, SpeedLevel, TargetC } from "./printer-setting"
import { StudioSlot } from "./studio-slot"

export const ButtonKind = Schema.Literals(["pause", "resume", "stop"])
export type ButtonKind = typeof ButtonKind.Type

// Load feeds a slot's filament to the nozzle its AMS is connected to, and unload pulls it back. Both heat that nozzle.
export const FeedKind = Schema.Literals(["slot-load", "slot-unload"])
export type FeedKind = typeof FeedKind.Type

// Object ids are the identify_id of the sliced file's slice_info.config, which the printer's s_obj list uses too.
export const ObjectIds = Schema.NonEmptyArray(Schema.Int)
export type ObjectIds = typeof ObjectIds.Type

export const PrinterCommandState = Schema.Literals(["pending", "confirmed", "failed"])
export type PrinterCommandState = typeof PrinterCommandState.Type

export const ButtonOrder = Schema.Struct({ kind: ButtonKind })

export const SkipObjectsOrder = Schema.Struct({
	kind: Schema.Literal("skip-objects"),
	objectIds: ObjectIds.annotate({
		description: "The objects to skip, by the id the plate's object list gives them.",
	}),
})

export const FeedOrder = Schema.Struct({ kind: FeedKind, slot: StudioSlot })
export type FeedOrder = typeof FeedOrder.Type

export const SpeedOrder = Schema.Struct({ kind: Schema.Literal("speed"), level: SpeedLevel })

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
	ButtonOrder,
	SkipObjectsOrder,
	FeedOrder,
	SpeedOrder,
	TemperatureOrder,
	FanOrder,
]).annotate({
	description:
		'The command: { kind: "pause" | "resume" | "stop" }, { kind: "skip-objects", objectIds }, { kind: "slot-load" | "slot-unload", slot }, { kind: "speed", level }, { kind: "temperature", heater, targetC } or { kind: "fan", fan, percent }.',
})
export type PrinterOrder = typeof PrinterOrder.Type

// An order the driver takes as it is. A skip also needs the plate's objects.
export type DirectOrder = Exclude<PrinterOrder, { readonly kind: "skip-objects" }>

export const isFeedOrder = (order: PrinterOrder): order is FeedOrder =>
	order.kind === "slot-load" || order.kind === "slot-unload"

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
