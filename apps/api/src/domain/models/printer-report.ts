import { Data } from "effect"
import type { AmsUnitReport } from "./ams-unit"
import type { FittedReport } from "./fitted-report"
import type { AmsReport } from "./tray-report"

export type ReportedNozzle = {
	readonly current: number
	readonly target: number
}

// What one message from the printer carries. A field the message omits keeps its earlier value, because the printer sends only what changed.
export type PrinterStatus = {
	// True for a report that carries every field, such as the answer to a request for all of them.
	readonly full?: boolean
	readonly gcodeState?: string
	readonly subtaskName?: string
	readonly gcodeFile?: string
	readonly taskId?: string
	readonly jobId?: string
	readonly subtaskId?: string
	readonly plateIndex?: number
	readonly progress?: number
	readonly remainingMinutes?: number
	readonly layer?: number
	readonly totalLayers?: number
	readonly printError?: number
	readonly failReason?: number
	// Every health message the printer lists now. An empty list means none, and a report that leaves the list out keeps the earlier one.
	readonly hms?: ReadonlyArray<{ readonly attr: number; readonly code: number }>
	readonly startTime?: Date
	// The printer's stage number, such as 7 for heating the nozzle.
	readonly stage?: number
	readonly nozzleTemp?: number
	readonly nozzleTarget?: number
	readonly bedTemp?: number
	readonly bedTarget?: number
	readonly chamberTemp?: number
	readonly chamberTarget?: number
	// A dual nozzle printer reports each nozzle apart from the active one in nozzleTemp.
	readonly leftNozzle?: ReportedNozzle
	readonly rightNozzle?: ReportedNozzle
	// 1 is Silent, 2 Standard, 3 Sport and 4 Ludicrous.
	readonly speedLevel?: number
	readonly doorOpen?: boolean
	// Fan speeds in percent.
	readonly partFan?: number
	readonly leftAuxFan?: number
	readonly rightAuxFan?: number
	readonly exhaustFan?: number
	// One tray code per slicer filament, in filament id order.
	readonly trayMapping?: ReadonlyArray<number>
	// The objects the printer skipped in this print, by the identify_id of the sliced file's slice_info.config.
	readonly skippedObjects?: ReadonlyArray<number>
	// The tray code each nozzle's extruder last fed from, and whether filament is in that extruder now.
	readonly rightNozzleTray?: number
	readonly rightNozzleLoaded?: boolean
	readonly leftNozzleTray?: number
	readonly leftNozzleLoaded?: boolean
}

export type PrinterEvent = Data.TaggedEnum<{
	// The first event of every connection. Anything may have happened on the printer since the one before.
	Connected: object
	Reported: {
		readonly status: PrinterStatus
		readonly ams?: AmsReport
		readonly fitted?: FittedReport
		readonly units?: ReadonlyArray<AmsUnitReport>
	}
	// The printer repeating the command that starts a print, which names the file it prints.
	PrintRequested: { readonly fileUrl: string }
}>
export const PrinterEvent = Data.taggedEnum<PrinterEvent>()
