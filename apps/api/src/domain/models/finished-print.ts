import type { Option } from "effect"
import type { PlateAtStart } from "./plate-at-start"
import type { PrinterJobId, PrintOutcome } from "./print-job"

// Everything the printer said that helps find the sliced file of a print.
export type PrintFile = {
	readonly url: Option.Option<string>
	readonly gcodeFile: Option.Option<string>
	readonly subtaskName: Option.Option<string>
	readonly plateIndex: Option.Option<number>
}

export type FinishedPrint = {
	readonly printerJobId: PrinterJobId
	readonly outcome: PrintOutcome
	readonly startedAt: Date
	// False when startedAt is only the moment the listener first saw the print.
	readonly startKnown: boolean
	// None when the print ended while the listener was not connected.
	readonly finishedAt: Option.Option<Date>
	// The last percentage reported while the print ran.
	readonly progress: Option.Option<number>
	readonly trayMapping: Option.Option<ReadonlyArray<number>>
	readonly file: PrintFile
	// None when spooled never saw this run printing under a plate name.
	readonly plate: Option.Option<PlateAtStart>
}
