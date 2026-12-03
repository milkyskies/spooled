import { Schema } from "effect"

export const PrinterCommandKind = Schema.Literals(["pause", "resume", "stop", "light"])
export type PrinterCommandKind = typeof PrinterCommandKind.Type

export const PrinterCommandState = Schema.Literals(["pending", "confirmed", "failed"])
export type PrinterCommandState = typeof PrinterCommandState.Type

// What the owner or an assistant asked the printer to do. The chamber light alone takes a value.
export type PrinterOrder =
	| { readonly kind: "pause" | "resume" | "stop" }
	| { readonly kind: "light"; readonly on: boolean }

// A command stays pending until a printer report shows its effect, and fails when the driver refuses it or no report shows the effect in time.
export class PrinterCommand extends Schema.Class<PrinterCommand>("PrinterCommand")({
	id: Schema.String,
	kind: PrinterCommandKind,
	lightOn: Schema.OptionFromNullOr(Schema.Boolean).annotate({
		description: "The light state asked for. Null for every kind but light.",
	}),
	state: PrinterCommandState,
	reason: Schema.OptionFromNullOr(Schema.String).annotate({
		description: "Why the command failed, in words for the owner. Null unless failed.",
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
	override get message() {
		return "Printer control is not set up"
	}
}

export class PrinterCommandWaiting extends Schema.TaggedError<PrinterCommandWaiting>()(
	"PrinterCommandWaiting",
	{},
) {
	override get message() {
		return "Another command is still waiting for the printer"
	}
}

export class PrinterCommandNotAllowed extends Schema.TaggedError<PrinterCommandNotAllowed>()(
	"PrinterCommandNotAllowed",
	{ reason: Schema.String },
) {
	override get message() {
		return this.reason
	}
}
