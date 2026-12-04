import { Data } from "effect"
import { QueueEntry } from "@/models/queue-entry"
import type { QueueDayEncoded } from "@/services/api/_generated/spooled"

export interface IdleTime {
	readonly startAt: Date
	readonly endAt: Date
}

// The queue as spooled planned it, with the owner's hours it was planned around. Both hours are HH:mm in Japan time.
export class QueueDay extends Data.Class<{
	readonly entries: ReadonlyArray<QueueEntry>
	readonly idle: ReadonlyArray<IdleTime>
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
			hoursStart: dto.hoursStart,
			hoursEnd: dto.hoursEnd,
			plateGapMinutes: dto.plateGapMinutes,
		})
	}
}
