import { Duration, Option, Schema } from "effect"
import { PlateId } from "../models/plate-id"
import type { PrintStart } from "../models/print-start"
import { QueueEntryId } from "../models/queue-entry"
import { Name } from "../models/values"

// The start spooled made for a run. The run takes the start's plate and queue entry, whatever the printer calls its file.
export const RunLink = Schema.Struct({
	startId: Schema.String,
	queueEntryId: QueueEntryId,
	plateId: Schema.OptionFromNullOr(PlateId),
	plateName: Name,
})
export type RunLink = typeof RunLink.Type

// A run first seen in this window around Send is the run that Send started.
export const linkWindow = { before: Duration.seconds(15), after: Duration.minutes(5) }

// The start a run that first appeared at firstSeenAt belongs to: the latest start, when it pressed Send and has no run yet.
export const startOfRun = (
	start: Option.Option<PrintStart>,
	firstSeenAt: Date,
): Option.Option<PrintStart> =>
	Option.filter(start, ({ sentAt, runFirstSeenAt }) => {
		if (Option.isSome(runFirstSeenAt) || Option.isNone(sentAt)) return false

		const sent = sentAt.value.getTime()
		const seen = firstSeenAt.getTime()

		return (
			seen >= sent - Duration.toMillis(linkWindow.before) &&
			seen <= sent + Duration.toMillis(linkWindow.after)
		)
	})
