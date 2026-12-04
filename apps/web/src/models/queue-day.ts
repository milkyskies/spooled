import { Data } from "effect"
import { QueueEntry } from "@/models/queue-entry"
import type { QueueDayEncoded } from "@/services/api/_generated/spooled"

export interface IdleTime {
	readonly startAt: Date
	readonly endAt: Date
}

// The print on the printer when no queued run stands for it, with the end the planner waits for.
export interface OutsidePrint {
	readonly plate: string | undefined
	readonly startedAt: Date
	readonly endsAt: Date
	readonly paused: boolean
}

// The queue as spooled planned it, with the owner's hours it was planned around. Both hours are HH:mm in Japan time.
export class QueueDay extends Data.Class<{
	readonly entries: ReadonlyArray<QueueEntry>
	readonly idle: ReadonlyArray<IdleTime>
	readonly outsidePrint: OutsidePrint | undefined
	readonly hoursStart: string
	readonly hoursEnd: string
	readonly plateGapMinutes: number
}> {
	static fromApi(dto: QueueDayEncoded): QueueDay {
		return new QueueDay({
			entries: dto.entries.map(QueueEntry.fromApi),
			idle: dto.idle.map((block) => ({
				startAt: new Date(block.startAt),
				endAt: new Date(block.endAt),
			})),
			outsidePrint: dto.outsidePrint
				? {
						plate: dto.outsidePrint.plate ?? undefined,
						startedAt: new Date(dto.outsidePrint.startedAt),
						endsAt: new Date(dto.outsidePrint.endsAt),
						paused: dto.outsidePrint.paused,
					}
				: undefined,
			hoursStart: dto.hoursStart,
			hoursEnd: dto.hoursEnd,
			plateGapMinutes: dto.plateGapMinutes,
		})
	}
}
