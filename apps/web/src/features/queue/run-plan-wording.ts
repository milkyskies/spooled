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
