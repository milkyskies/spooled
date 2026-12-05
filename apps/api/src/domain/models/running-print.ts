import { Schema } from "effect"
import { RunLink } from "../services/run-link"
import { FinishedPrint } from "./finished-print"
import { heldValueSchema } from "./held-value"
import { PlateAtStart } from "./plate-at-start"
import { PrinterJobId } from "./print-job"
import { PrintSetup } from "./print-setup"
import { SlotLoad } from "./slot-load"
import { Name } from "./values"

// The ids and the start time the printer showed at one moment.
export const ShownIds = Schema.Struct({
	taskId: Schema.OptionFromNullOr(Schema.String),
	jobId: Schema.OptionFromNullOr(Schema.String),
	subtaskId: Schema.OptionFromNullOr(Schema.String),
	// The start the printer gave, on its own clock.
	startTime: Schema.OptionFromNullOr(Schema.Date),
})
export type ShownIds = typeof ShownIds.Type

const heldId = heldValueSchema(Schema.String)

// What is known of a run on the printer that cannot be learned again after a restart.
export const RunRecord = Schema.Struct({
	// Names the run. Two runs are never first seen at one moment.
	firstSeenAt: Schema.Date,
	// True when spooled watched the printer go from rest into the run.
	startSeen: Schema.Boolean,
	// True when spooled first saw the run before it had begun to print.
	firstSeenPreparing: Schema.Boolean,
	// A run saved twice becomes one print job, because a settled id no longer changes.
	printerJobId: PrinterJobId,
	// False while the id in the job id can still turn out to be the previous print's, or is missing.
	printerJobSettled: Schema.Boolean,
	plateName: Schema.OptionFromNullOr(Name),
	taskId: heldId,
	jobId: heldId,
	subtaskId: heldId,
	startTime: heldValueSchema(Schema.Date),
	// None when spooled did not see what the printer showed before this run.
	shownBefore: Schema.OptionFromNullOr(ShownIds),
	// True once this run has been reported as RUNNING.
	seenRunning: Schema.Boolean,
	pastFirstLayer: Schema.Boolean,
	progress: Schema.OptionFromNullOr(Schema.Finite),
	// The highest layer reported while the run printed. A printer can reset the layer to 0 as a print ends, so the last report is not kept.
	lastLayer: Schema.OptionFromOptionalKey(Schema.Int),
	// The number of layers the printer said the print has.
	layerCount: Schema.OptionFromOptionalKey(Schema.Int),
	trayMapping: Schema.OptionFromNullOr(Schema.Array(Schema.Int)),
	// The fail reason the printer already showed before this run.
	earlierFailReason: Schema.OptionFromNullOr(Schema.Finite),
	cancelled: Schema.Boolean,
	fileUrl: Schema.OptionFromNullOr(Schema.String),
	// True once the run's first layer has been acted on, so a restart does not link the printer's codes a second time.
	firstLayerAnnounced: Schema.Boolean,
	plate: Schema.OptionFromNullOr(PlateAtStart),
	// False once the run was joined again without the proof its plate needs.
	plateProvable: Schema.Boolean,
	// The start spooled made for this run. Its plate name is the run's, whatever the printer calls the file.
	startLink: Schema.OptionFromOptionalKey(RunLink),
})
export type RunRecord = typeof RunRecord.Type

// How a run ended, as far as spooled knows.
export const PrintEnd = Schema.TaggedUnion({
	Seen: { print: FinishedPrint },
	// The printer went idle or showed another print, and the end of this one was never reported.
	NotSeen: {},
})
export type PrintEnd = typeof PrintEnd.Type

// An ended print whose job is still to be recorded.
export const EndedRun = Schema.Struct({
	end: PrintEnd,
	// What the slots held when the end was stored.
	slots: Schema.Array(SlotLoad),
})
export type EndedRun = typeof EndedRun.Type

// A print spooled has written down and not yet recorded as a job. It counts in no list, total, cost or stock.
export const RunningPrint = Schema.Struct({
	run: RunRecord,
	setup: PrintSetup,
	// What the slots held when the print was first stored.
	startSlots: Schema.Array(SlotLoad),
	// True once the start of the run is saved as an event, with the action that moves its queue entry to printing.
	queueStarted: Schema.Boolean,
	// None while the print is on the printer.
	ended: Schema.OptionFromNullOr(EndedRun),
	// Failed attempts to record the ended print.
	attempts: Schema.Int,
	// None before the first failure, and again once the attempts have run out.
	nextAttemptAt: Schema.OptionFromNullOr(Schema.Date),
	lastError: Schema.OptionFromNullOr(Schema.String),
	// When the stored print last changed.
	updatedAt: Schema.Date,
})
export type RunningPrint = typeof RunningPrint.Type
