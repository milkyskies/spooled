import { Option, Order } from "effect"
import type { FilamentWarning } from "../models/filament-warning"
import type { OrderId, OrderRecord, PlatformOrderId } from "../models/order"
import {
	type CheckedQueueEntry,
	QueuedEntry,
	QueueEntryRecord,
	type RunVersion,
} from "../models/queue-entry"
import { type CurrentSetup, setupChanges } from "./current-setup"
import { japanDate } from "./japan-date"
import { type IdleBlock, type OwnerHours, type PlanPin, planQueueTimes } from "./queue-planner"
import type { RunOnPrinter } from "./run-on-printer"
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

export type QueueTimesSettings = {
	readonly hours: OwnerHours
	readonly gapMinutes: number
}

const pinOf = (entry: CheckedQueueEntry): Option.Option<PlanPin> =>
	Option.orElse(
		Option.map(entry.pinnedStartAt, (notBefore): PlanPin => ({ kind: "startAt", notBefore })),
		() => Option.map(entry.pinnedPlace, (place): PlanPin => ({ kind: "place", place })),
	)

// Takes entries already in queue order, which settles ties. The run on the printer keeps the times the printer gives it, and the planner places the other runs inside the owner's hours after it, or from now. A print from outside the queue holds the printer the same way. The entries come back in the order they print.
export const estimateQueue = (input: {
	readonly entries: ReadonlyArray<CheckedQueueEntry>
	readonly now: Date
	readonly onPrinter: Option.Option<RunOnPrinter>
	readonly setup: CurrentSetup
	readonly warningsFor: (entry: CheckedQueueEntry) => ReadonlyArray<FilamentWarning>
	readonly versionOf: (entry: CheckedQueueEntry) => {
		readonly version: Option.Option<RunVersion>
		readonly modelChanged: boolean
	}
	readonly settings: QueueTimesSettings
	readonly orderNumbers: ReadonlyMap<OrderId, PlatformOrderId>
}): { readonly entries: ReadonlyArray<QueuedEntry>; readonly idle: ReadonlyArray<IdleBlock> } => {
	const { entries, now, onPrinter, setup, warningsFor, versionOf, settings, orderNumbers } = input
	const fromLastReport = Option.exists(onPrinter, ({ live }) => !live)
	const isOnPrinter = (entry: CheckedQueueEntry) =>
		Option.exists(onPrinter, ({ entryId }) => Option.contains(entryId, entry.id))
	const plan = planQueueTimes({
		now,
		busyUntil: Option.map(onPrinter, ({ endsAt }) => endsAt),
		runs: entries
			.filter((entry) => !isOnPrinter(entry))
			.map((entry) => ({
				id: entry.id,
				minutes: Option.getOrElse(entry.minutes, () => 0),
				dueOn: entry.dueOn,
				pin: pinOf(entry),
			})),
		hours: settings.hours,
		gapMinutes: settings.gapMinutes,
	})
	const byId = new Map(entries.map((entry) => [entry.id, entry]))
	const printing = entries.flatMap((entry) =>
		Option.match(
			Option.filter(onPrinter, () => isOnPrinter(entry)),
			{
				onNone: () => [],
				onSome: ({ startedAt, endsAt }) => [{ entry, startAt: startedAt, finishAt: endsAt }],
			},
		),
	)
	const planned = plan.runs.flatMap((times) => {
		const entry = byId.get(times.id)

		return entry === undefined ? [] : [{ entry, startAt: times.startAt, finishAt: times.finishAt }]
	})

	const queued = [...printing, ...planned].map(
		({ entry, startAt, finishAt }) =>
			new QueuedEntry({
				...entry,
				estimatedStartAt: startAt,
				estimatedFinishAt: finishAt,
				fromLastReport,
				// Finishing on the due day is still in time.
				late: Option.exists(entry.dueOn, (dueOn) => japanDate(finishAt) > dueOn),
				orderNumber: Option.flatMap(entry.orderId, (id) =>
					Option.fromUndefinedOr(orderNumbers.get(id)),
				),
				minutesUnknown: Option.isNone(entry.minutes),
				// A run that has started can no longer be given another setup.
				setupChanges: entry.status === "queued" ? setupChanges(entry, setup) : [],
				filamentWarnings: entry.status === "queued" ? warningsFor(entry) : [],
				// The run on the printer prints what it was sent, whatever the plate's newest version is now.
				...(entry.status === "queued"
					? versionOf(entry)
					: { version: Option.none(), modelChanged: false }),
			}),
	)

	return { entries: queued, idle: plan.idle }
}
