import { Schema } from "effect"
import { BedType } from "./bed"
import { FilamentWarning } from "./filament-warning"
import { NozzleDiameterMm } from "./nozzle"
import { OrderId } from "./order"
import { PlateId } from "./plate-id"
import { PrintMinutes, PrintPurpose } from "./print-job"
import { PrintJobId } from "./print-job-id"
import { SetupChange } from "./print-setup"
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
	// The setup the entry's plate was sliced for. Null without a plate, or when the plate says nothing about it.
	nozzleDiameterMm: Schema.OptionFromNullOr(NozzleDiameterMm),
	bedType: Schema.OptionFromNullOr(BedType),
}) {}

export class QueuedEntry extends QueueEntryRecord.extend<QueuedEntry>("QueuedEntry")({
	// When this run would finish if the printer started now and ran the queue in order without a break.
	estimatedFinishAt: Schema.Date,
	late: Schema.Boolean,
	// True when the entry has no minutes, so it adds nothing to the estimates.
	minutesUnknown: Schema.Boolean,
	setupChanges: Schema.Array(SetupChange).annotate({
		description:
			"What to change on the printer before this run, because what is fitted differs from what the plate was sliced for. It is a warning and blocks nothing. An empty list means everything known agrees.",
	}),
	filamentWarnings: Schema.Array(FilamentWarning).annotate({
		description:
			"The filaments of the plate that have no limits, or are not tested on what is fitted. It is a warning and blocks nothing. An unknown or contradicted nozzle or build plate gives no test warning.",
	}),
}) {}
