import { Schema } from "effect"
import { BedType } from "./bed"
import { FilamentWarning } from "./filament-warning"
import { NozzleDiameterMm } from "./nozzle"
import { OrderId, PlatformOrderId } from "./order"
import { PlateId } from "./plate-id"
import { PlateVersionId } from "./plate-version"
import { PrintMinutes, PrintPurpose } from "./print-job"
import { PrintJobId } from "./print-job-id"
import { SetupChange } from "./print-setup"
import { Readiness } from "./readiness"
import { SlicedFileId } from "./sliced-file"
import { SlotLine } from "./slot-line"
import { CalendarDate, Name, Slug } from "./values"

export const QueueEntryId = Schema.String.check(Schema.isUUID()).pipe(Schema.brand("QueueEntryId"))
export type QueueEntryId = typeof QueueEntryId.Type

export const QueueStatus = Schema.Literals(["queued", "printing", "done", "cancelled"])
export type QueueStatus = typeof QueueStatus.Type

// The bounds are what a Postgres integer column holds.
export const QueuePriority = Schema.Int.check(
	Schema.isBetween({ minimum: -2_147_483_648, maximum: 2_147_483_647 }),
)

// The checklist of one run. The first three are ticked before the print starts.
export const runChecklist = {
	plateWashed: Schema.Boolean.annotate({ description: "The build plate has been washed." }),
	rightPlateOn: Schema.Boolean.annotate({
		description: "The build plate the plate was sliced for is on the printer.",
	}),
	levelingOn: Schema.Boolean.annotate({
		description: "Bed leveling is switched on for the print.",
	}),
	firstLayerWatched: Schema.Boolean.annotate({
		description:
			"The first layer was watched, ticked after the print starts. It does not count towards readyToStart.",
	}),
}

// A place counts from 1 for the first run waiting behind the run on the printer.
export const PinnedPlace = Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 10_000 }))

// The owner's drag of a run, which the planner keeps. A place in the order, or a start no earlier than a time.
export const QueuePin = Schema.Union([
	Schema.Struct({ kind: Schema.Literal("place"), place: PinnedPlace }),
	Schema.Struct({ kind: Schema.Literal("startAt"), notBefore: Schema.Date }),
])
export type QueuePin = typeof QueuePin.Type

const PrintAnyway = Schema.Boolean.annotate({
	description: "True when the owner said to print the run although its plate is not ready.",
})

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
	printAnyway: PrintAnyway,
	pinnedPlace: Schema.OptionFromNullOr(PinnedPlace).annotate({
		description:
			"The place in the order the owner dragged the run to, counting from 1 behind the run on the printer. Null when the run is not pinned to a place.",
	}),
	pinnedStartAt: Schema.OptionFromNullOr(Schema.Date).annotate({
		description:
			"The time the owner dragged the run to on the day strip. The run starts no earlier, and the planner arranges the others around it. Null when the run is not pinned to a time.",
	}),
	pinnedVersionId: Schema.OptionFromNullOr(PlateVersionId).annotate({
		description:
			"The older plate version the owner pinned the run to. Null when the run follows the newest version.",
	}),
	...runChecklist,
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

// An entry as it is read back, with what is worked out about its plate now.
export class CheckedQueueEntry extends QueueEntryRecord.extend<CheckedQueueEntry>(
	"CheckedQueueEntry",
)({
	readiness: Schema.OptionFromNullOr(Readiness).annotate({
		description:
			"Whether the entry's plate is ready to print now. A test run leaves out the tested check. Null for an entry without a plate.",
	}),
	readyToStart: Schema.Boolean.annotate({
		description:
			"True when plateWashed, rightPlateOn and levelingOn are all ticked, and the readiness is ready or printAnyway is set. An entry without a plate needs only the three ticks. It never stops the printer.",
	}),
	slotLines: Schema.Array(SlotLine).annotate({
		description:
			"For each filament of the plate, the slot it comes from and the grams recorded on the spool there against the grams the plate needs, as the slots are now. A line other than Enough does not change readiness or readyToStart, and nothing stops a print started in Studio. StartPrint refuses the run unless every line is Enough, or Short with printAnyway set. Empty for an entry without a plate.",
	}),
}) {}

// The plate version a run will print, and the file a start sends.
export class RunVersion extends Schema.Class<RunVersion>("RunVersion")({
	versionId: PlateVersionId,
	number: Schema.Int.annotate({ description: "The number of the version the run will print." }),
	newestNumber: Schema.Int.annotate({
		description:
			"The number of the plate's newest version with a slice. Higher than number when the run is pinned to an older version.",
	}),
	fileId: SlicedFileId.annotate({ description: "The sliced file a start sends." }),
	fingerprint: Schema.String.annotate({
		description: "The hash of the G-code a start sends, which names the file.",
	}),
	slicedAt: Schema.Date.annotate({ description: "When that file was sliced." }),
}) {}

export class QueuedEntry extends CheckedQueueEntry.extend<QueuedEntry>("QueuedEntry")({
	estimatedStartAt: Schema.Date.annotate({
		description:
			"When the run started, for the run on the printer. For a queued run, the start the planner gives it: only inside the owner's hours, after the gap for clearing the plate, and no earlier than a time the owner pinned it to.",
	}),
	estimatedFinishAt: Schema.Date.annotate({
		description:
			"When the run would finish. For the run on the printer it is now plus the minutes the printer reports left. A run may finish outside the owner's hours.",
	}),
	fromLastReport: Schema.Boolean.annotate({
		description:
			"True when the print on the printer is paused or the printer is not reporting, so the times rest on its last report and move once it runs again.",
	}),
	late: Schema.Boolean.annotate({
		description:
			"True when estimatedFinishAt falls after the due day in Japan, because no order of the queue inside the owner's hours finishes the run in time, or because a pin holds it back.",
	}),
	orderNumber: Schema.OptionFromNullOr(PlatformOrderId).annotate({
		description:
			"The marketplace's number of the order the run is for, to name it. Null for a run for no paid order.",
	}),
	// True when the entry has no minutes, so it adds nothing to the estimates.
	minutesUnknown: Schema.Boolean,
	setupChanges: Schema.Array(SetupChange).annotate({
		description:
			"What to change on the printer before this run, because what is fitted differs from what the plate was sliced for. An empty list means everything known agrees. The setup check of readiness also requires both sides to be known.",
	}),
	version: Schema.OptionFromNullOr(RunVersion).annotate({
		description:
			"The plate version a waiting run will print: the newest unless the owner pinned an older one. Null for a run without a plate, a plate with no slice, and the run on the printer.",
	}),
	modelChanged: Schema.Boolean.annotate({
		description:
			"True when the plate's last slice report names a STEP file changed since the newest slice, and the run follows the newest version. A start is refused until the plate is sliced again.",
	}),
	filamentWarnings: Schema.Array(FilamentWarning).annotate({
		description:
			"The filaments of the plate that have no limits, or are not tested on what is fitted. An unknown or contradicted nozzle or build plate gives no test warning. The temperatures and tested checks of readiness cover the same filaments.",
	}),
}) {}
