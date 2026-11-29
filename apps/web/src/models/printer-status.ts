import { Data } from "effect"

export type PrinterState = "offline" | "idle" | "printing" | "paused" | "finished" | "failed"

export interface PrinterStatusApi {
	readonly connected: boolean
	readonly state: PrinterState
	readonly plate: string | null
	readonly progressPercent: number | null
	readonly remainingMinutes: number | null
	readonly layer: number | null
	readonly totalLayers: number | null
	readonly startedAt: string | null
	readonly updatedAt: string | null
	readonly queueEntryId: string | null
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
	readonly queueEntryId: string | undefined
}> {
	static fromApi(dto: PrinterStatusApi): PrinterStatus {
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
			queueEntryId: dto.queueEntryId ?? undefined,
		})
	}
}
