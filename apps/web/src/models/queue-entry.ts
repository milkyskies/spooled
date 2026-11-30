import { Data } from "effect"
import type { QueuedEntry } from "@/services/api/_generated/spooled"

export type QueuePurpose = "stock" | "personal" | "test" | "gift"

export type SetupChange = QueuedEntry["setupChanges"][number]

export type FilamentWarning = QueuedEntry["filamentWarnings"][number]

export type QueueStatus = "queued" | "printing" | "done" | "cancelled"

export class QueueEntry extends Data.Class<{
	readonly id: string
	readonly plateName: string | undefined
	readonly designSlug: string | undefined
	readonly label: string | undefined
	readonly minutes: number | undefined
	readonly minutesUnknown: boolean
	readonly purpose: QueuePurpose
	readonly orderId: string | undefined
	readonly dueOn: string | undefined
	readonly priority: number
	readonly status: QueueStatus
	readonly notes: string | undefined
	readonly estimatedFinishAt: Date
	readonly late: boolean
	// What to change on the printer before this plate, which never blocks it.
	readonly setupChanges: ReadonlyArray<SetupChange>
	readonly filamentWarnings: ReadonlyArray<FilamentWarning>
}> {
	static fromApi(dto: QueuedEntry): QueueEntry {
		return new QueueEntry({
			id: dto.id,
			plateName: dto.plateName ?? undefined,
			designSlug: dto.designSlug ?? undefined,
			label: dto.label ?? undefined,
			minutes: dto.minutes ?? undefined,
			minutesUnknown: dto.minutesUnknown,
			purpose: dto.purpose,
			orderId: dto.orderId ?? undefined,
			dueOn: dto.dueOn ?? undefined,
			priority: dto.priority,
			status: dto.status,
			notes: dto.notes ?? undefined,
			estimatedFinishAt: new Date(dto.estimatedFinishAt),
			late: dto.late,
			setupChanges: dto.setupChanges,
			filamentWarnings: dto.filamentWarnings,
		})
	}

	get title(): string {
		return this.plateName ?? this.label ?? "Untitled print"
	}
}
