import { Schema } from "effect"
import { PlateAtStart } from "./plate-at-start"
import { PrinterJobId, PrintOutcome } from "./print-job"
import { SeenFault } from "./printer-fault"

// Everything the printer said that helps find the sliced file of a print.
export const PrintFile = Schema.Struct({
	url: Schema.OptionFromNullOr(Schema.String),
	gcodeFile: Schema.OptionFromNullOr(Schema.String),
	subtaskName: Schema.OptionFromNullOr(Schema.String),
	plateIndex: Schema.OptionFromNullOr(Schema.Finite),
	// Names the run, whose file spooled may have saved while it printed. A print stored before this field existed names none.
	runFirstSeenAt: Schema.OptionFromOptionalKey(Schema.Date),
})
export type PrintFile = typeof PrintFile.Type

export const FinishedPrint = Schema.Struct({
	printerJobId: PrinterJobId,
	outcome: PrintOutcome,
	startedAt: Schema.Date,
	// False when startedAt is only the moment the listener first saw the print.
	startKnown: Schema.Boolean,
	// None when the print ended while the listener was not connected.
	finishedAt: Schema.OptionFromNullOr(Schema.Date),
	// The last percentage reported while the print ran.
	progress: Schema.OptionFromNullOr(Schema.Finite),
	// The highest layer reported while the print ran, and the printer's own count of layers.
	lastLayer: Schema.OptionFromOptionalKey(Schema.Int),
	layerCount: Schema.OptionFromOptionalKey(Schema.Int),
	trayMapping: Schema.OptionFromNullOr(Schema.Array(Schema.Int)),
	file: PrintFile,
	// None when spooled never saw this run printing under a plate name.
	plate: Schema.OptionFromNullOr(PlateAtStart),
	// The faults the printer listed during the run, oldest first. A print stored before this field existed has none.
	faults: Schema.OptionFromOptionalNullOr(Schema.Array(SeenFault)),
	// For an end first reported after a dropped connection or a restart, the seconds since spooled last heard the print. The print ended within that gap before finishedAt.
	endGapSeconds: Schema.OptionFromOptionalKey(Schema.Int),
})
export type FinishedPrint = typeof FinishedPrint.Type
