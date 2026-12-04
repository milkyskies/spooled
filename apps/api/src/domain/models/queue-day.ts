import { Schema } from "effect"
import { ClockTime } from "./alert-settings"
import { QueuedEntry } from "./queue-entry"
import { PlateGapMinutes } from "./settings"

export class IdleTime extends Schema.Class<IdleTime>("IdleTime")({
	startAt: Schema.Date,
	endAt: Schema.Date,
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
	hoursStart: ClockTime,
	hoursEnd: ClockTime,
	plateGapMinutes: PlateGapMinutes,
}) {}
