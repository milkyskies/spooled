import { Schema } from "effect"

export const ButtonKind = Schema.Literals(["pause", "resume", "stop"])
export type ButtonKind = typeof ButtonKind.Type

export const ButtonCommand = Schema.Struct({ kind: ButtonKind })
export type ButtonCommand = typeof ButtonCommand.Type

// plate counts from 1, as Studio's plates and the sliced file's Metadata/plate_<n>.gcode do.
export const PrintPrepare = Schema.Struct({
	kind: Schema.Literal("print-prepare"),
	fileUrl: Schema.String,
	plate: Schema.Number.check(Schema.isInt(), Schema.isGreaterThanOrEqualTo(1)),
})
export type PrintPrepare = typeof PrintPrepare.Type

export const PrintSend = Schema.Struct({
	kind: Schema.Literal("print-send"),
	prepareId: Schema.String,
})
export type PrintSend = typeof PrintSend.Type

export const PrintCancel = Schema.Struct({
	kind: Schema.Literal("print-cancel"),
	prepareId: Schema.String,
})
export type PrintCancel = typeof PrintCancel.Type

export const Command = Schema.Union([ButtonCommand, PrintPrepare, PrintSend, PrintCancel])
export type Command = typeof Command.Type

export const CommandId = Schema.String.check(Schema.isUUID())

export const CommandState = Schema.Literals(["running", "sent", "failed"])

// One filament of the plate and the slot Studio's Send print job dialog gives it. slot is written as the dialog shows it, such as "A2" or "Ext".
export const SlotMapping = Schema.Struct({
	filament: Schema.String,
	colourHex: Schema.OptionFromNullOr(Schema.String),
	slot: Schema.String,
})
export type SlotMapping = typeof SlotMapping.Type

// sent means the click and any confirmation went through, not that the printer obeyed. A finished print-prepare also carries the dialog's mapping and the prepareId that print-send and print-cancel name.
export const CommandStatus = Schema.Struct({
	state: CommandState,
	reason: Schema.OptionFromOptionalKey(Schema.String),
	mapping: Schema.OptionFromOptionalKey(Schema.Array(SlotMapping)),
	prepareId: Schema.OptionFromOptionalKey(Schema.String),
})
export type CommandStatus = typeof CommandStatus.Type

export const CommandAccepted = Schema.Struct({ id: CommandId })

export class CommandBusy extends Schema.TaggedError<CommandBusy>()("CommandBusy", {
	reason: Schema.String,
}) {}

export class StudioUnavailable extends Schema.TaggedError<StudioUnavailable>()(
	"StudioUnavailable",
	{
		reason: Schema.String,
	},
) {}

export class CommandNotFound extends Schema.TaggedError<CommandNotFound>()("CommandNotFound", {
	reason: Schema.String,
}) {}
