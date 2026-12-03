import { Option, Schema } from "effect"

export const PlateClearanceState = Schema.Literals([
	"cleared",
	"not_cleared",
	"unknown",
	"in_use",
]).annotate({
	description:
		"cleared: someone said the last print's parts are off the build plate. not_cleared: a print ended and nobody has cleared the plate since. unknown: spooled did not see how the last print ended, or has never seen one. in_use: a print is on the plate.",
})
export type PlateClearanceState = typeof PlateClearanceState.Type

// Only the owner clears the plate today. An agent that judges a camera still is the planned second kind, and the column holds either without a migration.
export const PlateClearer = Schema.Union([
	Schema.Struct({ kind: Schema.Literal("owner") }),
	Schema.Struct({
		kind: Schema.Literal("agent"),
		name: Schema.String.annotate({ description: "The agent that judged the still." }),
		stillId: Schema.String.annotate({ description: "The camera still the agent judged." }),
	}),
]).annotate({ description: "Who said the plate is cleared." })
export type PlateClearer = typeof PlateClearer.Type

// One change of the plate's state. The latest change is the state now, and the earlier ones are the log.
export class PlateClearance extends Schema.Class<PlateClearance>("PlateClearance")({
	state: PlateClearanceState,
	clearedBy: Schema.OptionFromNullOr(PlateClearer).annotate({
		description: "Who cleared the plate. Null unless the state is cleared.",
	}),
	changedAt: Schema.OptionFromNullOr(Schema.Date).annotate({
		description: "When the state last changed. Null when spooled has never recorded one.",
	}),
}) {}

export const unknownClearance = new PlateClearance({
	state: "unknown",
	clearedBy: Option.none(),
	changedAt: Option.none(),
})

export class PlateNotMarkedCleared extends Schema.TaggedError<PlateNotMarkedCleared>()(
	"PlateNotMarkedCleared",
	{},
) {
	readonly category = "conflict"
	readonly retry = "after-fix"

	override get message() {
		return "The plate is not marked cleared, so there is nothing to undo"
	}
}
