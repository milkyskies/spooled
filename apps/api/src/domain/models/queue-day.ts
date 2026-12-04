import { Schema } from "effect"
import { ClockTime } from "./alert-settings"
import { QueuedEntry } from "./queue-entry"
import { PlateGapMinutes } from "./settings"

export class IdleTime extends Schema.Class<IdleTime>("IdleTime")({
	startAt: Schema.Date,
	endAt: Schema.Date,
}) {}

// The print on the printer when no queued run stands for it, such as one started in Studio. The planner holds the queue until its end.
export class OutsidePrint extends Schema.Class<OutsidePrint>("OutsidePrint")({
	plate: Schema.OptionFromNullOr(Schema.String),
	startedAt: Schema.Date,
	endsAt: Schema.Date,
	paused: Schema.Boolean,
}) {}

// The queue as the planner laid it out, with the owner's hours it was planned around.
export class QueueDay extends Schema.Class<QueueDay>("QueueDay")({
	entries: Schema.Array(QueuedEntry).annotate({
		description: "The run on the printer first, then the queued runs in the order they print.",
	}),
	idle: Schema.Array(IdleTime).annotate({
		description:
			"Time inside the owner's hours when the printer waits although it could print, because a run is pinned to a later start.",
	}),
	outsidePrint: Schema.OptionFromNullOr(OutsidePrint).annotate({
		description:
			"The print on the printer when no queue entry stands for it, with the end the planner waits for. Null when the printer is free or prints a queued run, which is then the first entry.",
	}),
	hoursStart: ClockTime,
	hoursEnd: ClockTime,
	plateGapMinutes: PlateGapMinutes,
}) {}
