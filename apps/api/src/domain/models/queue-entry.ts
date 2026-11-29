import { Schema } from "effect"
import { OrderId } from "./order"
import { PlateId } from "./plate-id"
import { PrintJobId, PrintMinutes, PrintPurpose } from "./print-job"
import { CalendarDate, Name, Slug } from "./values"

export const QueueEntryId = Schema.String.check(Schema.isUUID()).pipe(Schema.brand("QueueEntryId"))
export type QueueEntryId = typeof QueueEntryId.Type

export const QueueStatus = Schema.Literals(["queued", "printing", "done", "cancelled"])
export type QueueStatus = typeof QueueStatus.Type

// The bounds are what a Postgres integer column holds.
export const QueuePriority = Schema.Int.check(
	Schema.isBetween({ minimum: -2_147_483_648, maximum: 2_147_483_647 }),
)

// One row is one run of the printer.
export class QueueEntry extends Schema.Class<QueueEntry>("QueueEntry")({
	id: QueueEntryId,
	plateId: Schema.OptionFromNullOr(PlateId),
	label: Schema.OptionFromNullOr(Name),
	minutes: Schema.OptionFromNullOr(PrintMinutes),
	purpose: PrintPurpose,
	orderId: Schema.OptionFromNullOr(OrderId),
	dueOn: Schema.OptionFromNullOr(CalendarDate),
	priority: QueuePriority,
	status: QueueStatus,
	printJobId: Schema.OptionFromNullOr(PrintJobId),
	notes: Schema.OptionFromNullOr(Schema.String),
	createdAt: Schema.Date,
	updatedAt: Schema.Date,
}) {}

export class QueueEntryRecord extends QueueEntry.extend<QueueEntryRecord>("QueueEntryRecord")({
	plateName: Schema.OptionFromNullOr(Name),
	designSlug: Schema.OptionFromNullOr(Slug),
}) {}

export class QueuedEntry extends QueueEntryRecord.extend<QueuedEntry>("QueuedEntry")({
	// When this run would finish if the printer started now and ran the queue in order without a break.
	estimatedFinishAt: Schema.Date,
	late: Schema.Boolean,
	// True when the entry has no minutes, so it adds nothing to the estimates.
	minutesUnknown: Schema.Boolean,
}) {}
