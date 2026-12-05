import { Schema } from "effect"
import { DriverFailure } from "./driver-failure"
import { ColourHex } from "./filament"
import { QueueEntryId } from "./queue-entry"

// One row of Studio's Send print job dialog: a filament of the file and the slot Studio will feed it from, written as the dialog shows it, such as "A2" or "Ext".
export const StudioMappingRow = Schema.Struct({
	filament: Schema.String,
	colourHex: Schema.OptionFromNullOr(ColourHex),
	slot: Schema.String,
})
export type StudioMappingRow = typeof StudioMappingRow.Type

export const PrintStartState = Schema.Literals([
	"preparing",
	"starting",
	"started",
	"failed",
]).annotate({
	description:
		"preparing: Studio is opening the file and its Send dialog. starting: Studio pressed Send, and spooled waits for the printer to report the plate running. started: the printer reported it. failed: the start stopped, with a reason.",
})
export type PrintStartState = typeof PrintStartState.Type

// A start of a queued run through Bambu Studio.
export class PrintStart extends Schema.Class<PrintStart>("PrintStart")({
	id: Schema.String,
	queueEntryId: QueueEntryId,
	plateName: Schema.String,
	state: PrintStartState,
	error: Schema.OptionFromNullOr(DriverFailure).annotate({
		description:
			"Why the start failed, whether to try again, and what to fix first. Null unless failed.",
	}),
	mismatches: Schema.Array(Schema.String).annotate({
		description:
			"Each difference between the slots Studio chose and the slots spooled expects, when that stopped the start. Empty otherwise.",
	}),
	requestedAt: Schema.Date,
	settledAt: Schema.OptionFromNullOr(Schema.Date),
	sentAt: Schema.OptionFromOptionalKey(Schema.Date).annotate({
		description: "When Studio was told to press Send. Absent before that.",
	}),
	runFirstSeenAt: Schema.OptionFromOptionalKey(Schema.Date).annotate({
		description:
			"When the printer first reported the run this start sent. Absent until spooled linked a run to the start.",
	}),
}) {}

export class PrintStartRefused extends Schema.TaggedError<PrintStartRefused>()(
	"PrintStartRefused",
	{ reason: Schema.String },
) {
	readonly category = "conflict"
	readonly retry = "after-fix"

	override get message() {
		return this.reason
	}
}
