import { Data } from "effect"
import type { FanName, SpeedLevel } from "@/models/printer-command"
import type { SlotLine } from "@/models/slot-line"
import type { LivePrinterStatus } from "@/services/api/_generated/spooled"

export type PrinterState = "offline" | "idle" | "printing" | "paused" | "finished" | "failed"

export interface PrinterFault {
	readonly code: string
	readonly text: string | undefined
}

export interface Heater {
	readonly current: number
	readonly target: number | undefined
}

export interface Fan {
	readonly id: FanName
	readonly name: string
	readonly percent: number
}

const heaterOf = (dto: { current: number; target: number | null } | null): Heater | undefined =>
	dto === null ? undefined : { current: dto.current, target: dto.target ?? undefined }

export type DryPhase =
	| "off"
	| "checking"
	| "drying"
	| "cooling"
	| "stopping"
	| "error"
	| "heaterOutOfControl"

export type NozzlePosition = "left-nozzle" | "right-nozzle"

// The slot whose filament reaches a nozzle now, such as ams1-2 or external. Undefined when the nozzle holds none.
export interface NozzleFeed {
	readonly nozzle: NozzlePosition
	readonly slot: string | undefined
}

export interface AmsUnit {
	// The name slots start with, such as ams1 or amsht1.
	readonly unit: string
	// Undefined for a unit that sends only the one-to-five index, which is never converted.
	readonly humidityPercent: number | undefined
	readonly dryPhase: DryPhase | undefined
	readonly dryMinutesLeft: number | undefined
	readonly dryTemperature: number | undefined
}

export class PrinterStatus extends Data.Class<{
	readonly connected: boolean
	readonly state: PrinterState
	readonly plate: string | undefined
	readonly progressPercent: number | undefined
	readonly remainingMinutes: number | undefined
	readonly layer: number | undefined
	readonly totalLayers: number | undefined
	readonly startedAt: Date | undefined
	readonly updatedAt: Date | undefined
	readonly faults: ReadonlyArray<PrinterFault>
	// The printer's stage in words, such as "Heating the nozzle". Undefined when it is in none.
	readonly stage: string | undefined
	readonly nozzle: Heater | undefined
	readonly bed: Heater | undefined
	readonly chamber: Heater | undefined
	// Each nozzle of the dual nozzle printer, undefined until the printer reports it.
	readonly leftNozzle: Heater | undefined
	readonly rightNozzle: Heater | undefined
	readonly speed: SpeedLevel | undefined
	// Undefined until the printer has reported its door.
	readonly doorOpen: boolean | undefined
	readonly fans: ReadonlyArray<Fan>
	readonly queueEntryId: string | undefined
	readonly slotLines: ReadonlyArray<SlotLine>
	// The API's own words for why no queued run can start now, which its start refusal uses too.
	readonly startBlockedBy: string | undefined
	readonly amsUnits: ReadonlyArray<AmsUnit>
	// Only the nozzles the printer has reported.
	readonly feeds: ReadonlyArray<NozzleFeed>
}> {
	static fromApi(dto: LivePrinterStatus): PrinterStatus {
		return new PrinterStatus({
			connected: dto.connected,
			state: dto.state,
			plate: dto.plate ?? undefined,
			progressPercent: dto.progressPercent ?? undefined,
			remainingMinutes: dto.remainingMinutes ?? undefined,
			layer: dto.layer ?? undefined,
			totalLayers: dto.totalLayers ?? undefined,
			startedAt: dto.startedAt ? new Date(dto.startedAt) : undefined,
			updatedAt: dto.updatedAt ? new Date(dto.updatedAt) : undefined,
			stage: dto.stage ?? undefined,
			nozzle: heaterOf(dto.nozzle),
			bed: heaterOf(dto.bed),
			chamber: heaterOf(dto.chamber),
			leftNozzle: heaterOf(dto.leftNozzle),
			rightNozzle: heaterOf(dto.rightNozzle),
			speed: dto.speed ?? undefined,
			doorOpen: dto.doorOpen ?? undefined,
			fans: dto.fans,
			faults: dto.faults.map((fault) => ({ code: fault.code, text: fault.text ?? undefined })),
			queueEntryId: dto.queueEntryId ?? undefined,
			slotLines: dto.slotLines,
			startBlockedBy: dto.startBlockedBy ?? undefined,
			amsUnits: dto.amsUnits.map((unit) => ({
				unit: unit.unit,
				humidityPercent: unit.humidityPercent ?? undefined,
				dryPhase: unit.dryPhase ?? undefined,
				dryMinutesLeft: unit.dryMinutesLeft ?? undefined,
				dryTemperature: unit.dryTemperature ?? undefined,
			})),
			feeds: dto.feeds.map((feed) => ({ nozzle: feed.nozzle, slot: feed.slot ?? undefined })),
		})
	}
}
