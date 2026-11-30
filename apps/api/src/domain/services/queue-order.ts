import { DateTime, Option, Order } from "effect"
import type { FilamentWarning } from "../models/filament-warning"
import type { OrderRecord } from "../models/order"
import { type CheckedQueueEntry, QueuedEntry, QueueEntryRecord } from "../models/queue-entry"
import { type CurrentSetup, setupChanges } from "./current-setup"
import { japanDate } from "./japan-date"
import { shipByOf } from "./ship-by"

// An entry for an order is due when the order must ship. A shipped or called off order is no longer due, so its entry loses the date.
export const withDueDates = (
	entries: ReadonlyArray<QueueEntryRecord>,
	orders: ReadonlyArray<OrderRecord>,
): ReadonlyArray<QueueEntryRecord> => {
	const due = new Map(
		orders.filter((order) => order.status === "paid").map((order) => [order.id, shipByOf(order)]),
	)

	return entries.map((entry) =>
		Option.match(entry.orderId, {
			onNone: () => entry,
			onSome: (orderId) =>
				new QueueEntryRecord({ ...entry, dueOn: due.get(orderId) ?? Option.none() }),
		}),
	)
}

// Calendar dates written as YYYY-MM-DD sort as text, and no date sorts after every date.
export const byDueDate: Order.Order<Option.Option<string>> = Order.mapInput(
	Order.String,
	(dueOn: Option.Option<string>) => Option.getOrElse(dueOn, () => "9999-99-99"),
)

const queueOrder: Order.Order<QueueEntryRecord> = Order.combineAll([
	Order.mapInput(byDueDate, (entry: QueueEntryRecord) => entry.dueOn),
	Order.mapInput(Order.flip(Order.Number), (entry: QueueEntryRecord) => entry.priority),
	Order.mapInput(Order.Number, (entry: QueueEntryRecord) => entry.createdAt.getTime()),
	// Entries added together share a creation time, and their uuid v7 ids keep the order they were added in.
	Order.mapInput(Order.String, (entry: QueueEntryRecord) => entry.id),
])

export const inQueueOrder = (
	entries: ReadonlyArray<QueueEntryRecord>,
): ReadonlyArray<QueueEntryRecord> => entries.toSorted(queueOrder)

// Takes entries already in queue order, and adds up their minutes from now.
export const estimateQueue = (
	entries: ReadonlyArray<CheckedQueueEntry>,
	now: Date,
	setup: CurrentSetup,
	warningsFor: (entry: CheckedQueueEntry) => ReadonlyArray<FilamentWarning>,
): ReadonlyArray<QueuedEntry> => {
	let minutesAhead = 0

	return entries.map((entry) => {
		minutesAhead += Option.getOrElse(entry.minutes, () => 0)

		const estimatedFinishAt = DateTime.toDateUtc(
			DateTime.add(DateTime.fromDateUnsafe(now), { minutes: minutesAhead }),
		)

		return new QueuedEntry({
			...entry,
			estimatedFinishAt,
			// Finishing on the due day is still in time.
			late: Option.exists(entry.dueOn, (dueOn) => japanDate(estimatedFinishAt) > dueOn),
			minutesUnknown: Option.isNone(entry.minutes),
			// A run that has started can no longer be given another setup.
			setupChanges: entry.status === "queued" ? setupChanges(entry, setup) : [],
			filamentWarnings: entry.status === "queued" ? warningsFor(entry) : [],
		})
	})
}
