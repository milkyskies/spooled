import { Data } from "effect"
import type {
	UpkeepLogEntryEncoded,
	UpkeepOverviewEncoded,
	UpkeepTaskStatusEncoded,
} from "@/services/api/_generated/spooled"

export type UpkeepState = UpkeepTaskStatusEncoded["state"]
export type UpkeepOwnerKind = UpkeepTaskStatusEncoded["ownerKind"]

export class UpkeepTask extends Data.Class<{
	readonly id: string
	readonly name: string
	readonly note: string | undefined
	readonly ownerKind: UpkeepOwnerKind
	readonly ownerName: string
	readonly intervalHours: number | undefined
	readonly intervalSource: string | undefined
	readonly state: UpkeepState
	readonly minutesSinceDone: number
	readonly lastDoneAt: Date | undefined
	readonly runsWithoutMinutes: number
}> {
	static fromApi(dto: UpkeepTaskStatusEncoded): UpkeepTask {
		return new UpkeepTask({
			...dto,
			note: dto.note ?? undefined,
			intervalHours: dto.intervalHours ?? undefined,
			intervalSource: dto.intervalSource ?? undefined,
			lastDoneAt: dto.lastDoneAt === null ? undefined : new Date(dto.lastDoneAt),
		})
	}
}

export class UpkeepLogEntry extends Data.Class<{
	readonly id: string
	readonly taskName: string
	readonly ownerName: string
	readonly doneAt: Date
	readonly comment: string | undefined
	readonly doneBy: string
}> {
	static fromApi(dto: UpkeepLogEntryEncoded): UpkeepLogEntry {
		return new UpkeepLogEntry({
			id: dto.id,
			taskName: dto.taskName,
			ownerName: dto.ownerName,
			doneAt: new Date(dto.doneAt),
			comment: dto.comment ?? undefined,
			doneBy: dto.doneBy,
		})
	}
}

export class Upkeep extends Data.Class<{
	readonly printerBaselineMinutes: number
	readonly printerMinutes: number
	readonly tasks: ReadonlyArray<UpkeepTask>
	readonly log: ReadonlyArray<UpkeepLogEntry>
}> {
	static fromApi(dto: UpkeepOverviewEncoded): Upkeep {
		return new Upkeep({
			printerBaselineMinutes: dto.printerBaselineMinutes,
			printerMinutes: dto.printerMinutes,
			tasks: dto.tasks.map(UpkeepTask.fromApi),
			log: dto.log.map(UpkeepLogEntry.fromApi),
		})
	}
}
