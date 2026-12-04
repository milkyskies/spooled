import { Effect, Schema } from "effect"
import { DriverFailure } from "./driver-failure"

export const PrinterCommandKind = Schema.Literals(["pause", "resume", "stop", "skip-objects"])
export type PrinterCommandKind = typeof PrinterCommandKind.Type

export type ButtonKind = Exclude<PrinterCommandKind, "skip-objects">

// Object ids are the identify_id of the sliced file's slice_info.config, which the printer's s_obj list uses too.
export type ObjectIds = readonly [number, ...Array<number>]

export const PrinterCommandState = Schema.Literals(["pending", "confirmed", "failed"])
export type PrinterCommandState = typeof PrinterCommandState.Type

// What the owner or an assistant asked the printer to do.
export type PrinterOrder =
	| { readonly kind: ButtonKind }
	| { readonly kind: "skip-objects"; readonly objectIds: ObjectIds }

// A command stays pending until a printer report shows its effect, and fails when the driver refuses it or no report shows the effect in time.
export class PrinterCommand extends Schema.Class<PrinterCommand>("PrinterCommand")({
	id: Schema.String,
	kind: PrinterCommandKind,
	objectIds: Schema.Array(Schema.Int)
		.annotate({
			description:
				"For skip-objects, the objects to skip, by the id the plate's object list gives them. Empty for the other kinds.",
		})
		.pipe(Schema.withConstructorDefault(Effect.succeed([]))),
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
