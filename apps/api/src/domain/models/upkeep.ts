import { Schema } from "effect"
import { BedId } from "./bed"
import { NozzleId } from "./nozzle"
import { Name, NonBlankText } from "./values"

export const UpkeepTaskId = Schema.String.check(Schema.isUUID()).pipe(Schema.brand("UpkeepTaskId"))
export type UpkeepTaskId = typeof UpkeepTaskId.Type

export const UpkeepLogEntryId = Schema.String.check(Schema.isUUID()).pipe(
	Schema.brand("UpkeepLogEntryId"),
)
export type UpkeepLogEntryId = typeof UpkeepLogEntryId.Type

export const UpkeepOwnerKind = Schema.Literals(["printer", "nozzle", "bed"]).annotate({
	description:
		"What the task belongs to: the printer, one nozzle or one build plate. A nozzle or build plate counts only the runs that had it fitted.",
})
export type UpkeepOwnerKind = typeof UpkeepOwnerKind.Type

export const UpkeepOwner = Schema.TaggedUnion({
	Printer: {},
	Nozzle: { nozzleId: NozzleId },
	Bed: { bedId: BedId },
})
export type UpkeepOwner = typeof UpkeepOwner.Type

export const IntervalHours = Schema.Int.check(
	Schema.isBetween({ minimum: 1, maximum: 100_000 }),
).annotate({ description: "Print hours after which the task is due, such as 200." })

export class UpkeepTask extends Schema.Class<UpkeepTask>("UpkeepTask")({
	id: UpkeepTaskId,
	name: Name,
	note: Schema.OptionFromNullOr(NonBlankText),
	owner: UpkeepOwner,
	intervalHours: Schema.OptionFromNullOr(IntervalHours),
	intervalSource: Schema.OptionFromNullOr(
		NonBlankText.annotate({
			description:
				"Where the interval comes from: the maker's page, another source, or the owner's approval. Required with an interval.",
		}),
	),
	createdAt: Schema.Date,
}) {}

// A task that was marked done. It keeps the task's name and its owner's name as they were, so it stays readable after either is deleted.
export class UpkeepLogEntry extends Schema.Class<UpkeepLogEntry>("UpkeepLogEntry")({
	id: UpkeepLogEntryId,
	taskId: Schema.OptionFromNullOr(UpkeepTaskId),
	taskName: Name,
	ownerName: Name,
	doneAt: Schema.Date,
	minutesAtDone: Schema.Int,
	comment: Schema.OptionFromNullOr(NonBlankText),
	doneBy: Name,
}) {}

export const UpkeepState = Schema.Literals(["ok", "due", "noInterval"])
export type UpkeepState = typeof UpkeepState.Type

export class UpkeepTaskStatus extends Schema.Class<UpkeepTaskStatus>("UpkeepTaskStatus")({
	id: UpkeepTaskId,
	name: Name,
	note: Schema.OptionFromNullOr(NonBlankText),
	ownerKind: UpkeepOwnerKind,
	ownerName: Name,
	intervalHours: Schema.OptionFromNullOr(IntervalHours),
	intervalSource: Schema.OptionFromNullOr(NonBlankText),
	state: UpkeepState,
	minutesSinceDone: Schema.Int,
	lastDoneAt: Schema.OptionFromNullOr(Schema.Date),
	runsWithoutMinutes: Schema.Int.annotate({
		description: "Runs of the owner that have no recorded minutes, so the hours are at least this.",
	}),
}) {}

export class UpkeepOverview extends Schema.Class<UpkeepOverview>("UpkeepOverview")({
	printerBaselineMinutes: Schema.Int,
	printerMinutes: Schema.Int.annotate({
		description: "Printer print minutes, the recorded runs plus the baseline.",
	}),
	tasks: Schema.Array(UpkeepTaskStatus),
	log: Schema.Array(UpkeepLogEntry),
}) {}
