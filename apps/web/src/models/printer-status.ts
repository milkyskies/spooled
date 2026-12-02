import { Data } from "effect"
import type { SlotLine } from "@/models/slot-line"
import type { LivePrinterStatus } from "@/services/api/_generated/spooled"

export type PrinterState = "offline" | "idle" | "printing" | "paused" | "finished" | "failed"

export interface PrinterFault {
	readonly code: string
	readonly text: string | undefined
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
	readonly queueEntryId: string | undefined
	readonly slotLines: ReadonlyArray<SlotLine>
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
			faults: dto.faults.map((fault) => ({ code: fault.code, text: fault.text ?? undefined })),
			queueEntryId: dto.queueEntryId ?? undefined,
			slotLines: dto.slotLines,
		})
	}
}
