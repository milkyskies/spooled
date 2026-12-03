import { Schema } from "effect"

export const CommandKind = Schema.Literals(["pause", "resume", "stop"])
export type CommandKind = typeof CommandKind.Type

export const Command = Schema.Struct({ kind: CommandKind })
export type Command = typeof Command.Type

export const CommandId = Schema.String.check(Schema.isUUID())

export const CommandState = Schema.Literals(["running", "sent", "failed"])

// sent means the click and any confirmation went through, not that the printer obeyed.
export const CommandStatus = Schema.Struct({
	state: CommandState,
	reason: Schema.OptionFromOptionalKey(Schema.String),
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
