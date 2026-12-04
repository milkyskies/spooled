import { differenceInCalendarDays, format } from "date-fns"
import { formatClock } from "@/lib/format"
import type { QueueEntry, QueuePin } from "@/models/queue-entry"

export const pinText = (pin: QueuePin, now: Date = new Date()) =>
	pin.kind === "place"
		? `Pinned to place ${pin.place}`
		: `Pinned to start from ${formatClock(pin.notBefore, now)}`

export const plannedText = (entry: QueueEntry, now: Date = new Date()) =>
	`${formatClock(entry.estimatedStartAt, now)} – ${formatClock(entry.estimatedFinishAt, now)}`

// A late run names the order it lets down, so the owner knows whom to tell.
export const lateText = (entry: QueueEntry) =>
	entry.orderNumber ? `Late for order ${entry.orderNumber}` : "Late"

// A queue row sits under the heading of its start day, so it gives clock times only and marks a finish on a later day.
export const rowClock = (entry: QueueEntry) => {
	const days = differenceInCalendarDays(entry.estimatedFinishAt, entry.estimatedStartAt)

	return {
		start: format(entry.estimatedStartAt, "HH:mm"),
		finish: `${format(entry.estimatedFinishAt, "HH:mm")}${days > 0 ? ` +${days}` : ""}`,
	}
}
