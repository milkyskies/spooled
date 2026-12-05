import { Data } from "effect"
import { Readiness } from "@/models/readiness"
import type { SlotLine } from "@/models/slot-line"
import type { CheckedQueueEntry, QueuedEntry } from "@/services/api/_generated/spooled"

export type QueuePurpose = "stock" | "personal" | "test" | "gift"

export type QueueStatus = "queued" | "printing" | "done" | "cancelled"

// The owner's drag of a run, which the planner keeps. A place counts from 1 behind the run on the printer.
export type QueuePin =
	| { readonly kind: "place"; readonly place: number }
	| { readonly kind: "startAt"; readonly notBefore: Date }

const pinOf = (dto: QueuedEntry): QueuePin | undefined => {
	if (dto.pinnedStartAt) return { kind: "startAt", notBefore: new Date(dto.pinnedStartAt) }
	if (dto.pinnedPlace) return { kind: "place", place: dto.pinnedPlace }

	return undefined
}

// The plate version a waiting run will print, and when its file was sliced.
export interface RunVersion {
	readonly versionId: string
	readonly number: number
	readonly newestNumber: number
	readonly fingerprint: string
	readonly slicedAt: Date
}

const versionOf = (dto: QueuedEntry): RunVersion | undefined =>
	dto.version
		? {
				versionId: dto.version.versionId,
				number: dto.version.number,
				newestNumber: dto.version.newestNumber,
				fingerprint: dto.version.fingerprint,
				slicedAt: new Date(dto.version.slicedAt),
			}
		: undefined

export type RunTick = "plateWashed" | "rightPlateOn" | "levelingOn" | "firstLayerWatched"

// What the owner changes on one run. A field left out keeps its value.
export class RunChange extends Data.Class<{
	readonly printAnyway?: boolean
	readonly plateWashed?: boolean
	readonly rightPlateOn?: boolean
	readonly levelingOn?: boolean
	readonly firstLayerWatched?: boolean
}> {}

const checkedFields = (dto: CheckedQueueEntry) => ({
	readiness: dto.readiness ? Readiness.fromApi(dto.readiness) : undefined,
	printAnyway: dto.printAnyway,
	plateWashed: dto.plateWashed,
	rightPlateOn: dto.rightPlateOn,
	levelingOn: dto.levelingOn,
	firstLayerWatched: dto.firstLayerWatched,
	readyToStart: dto.readyToStart,
	slotLines: dto.slotLines,
})

export class QueueEntry extends Data.Class<{
	readonly id: string
	readonly plateId: string | undefined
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
	readonly estimatedStartAt: Date
	readonly estimatedFinishAt: Date
	// True while the print on the printer is paused or the printer is not reporting, so the times rest on its last report.
	readonly fromLastReport: boolean
	readonly late: boolean
	// The marketplace's number of the order the run is for.
	readonly orderNumber: string | undefined
	readonly pin: QueuePin | undefined
	readonly pinnedVersionId: string | undefined
	// Undefined for a run without a plate, a plate with no slice, and the run on the printer.
	readonly version: RunVersion | undefined
	// The plate's model changed since its newest slice, so the run cannot start until it is sliced again.
	readonly modelChanged: boolean
	// Undefined for a run without a plate, which has nothing to check.
	readonly readiness: Readiness | undefined
	readonly printAnyway: boolean
	readonly plateWashed: boolean
	readonly rightPlateOn: boolean
	readonly levelingOn: boolean
	readonly firstLayerWatched: boolean
	readonly readyToStart: boolean
	// Warnings only. They never change whether the run is ready.
	readonly slotLines: ReadonlyArray<SlotLine>
}> {
	static fromApi(dto: QueuedEntry): QueueEntry {
		return new QueueEntry({
			id: dto.id,
			plateId: dto.plateId ?? undefined,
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
			estimatedStartAt: new Date(dto.estimatedStartAt),
			estimatedFinishAt: new Date(dto.estimatedFinishAt),
			fromLastReport: dto.fromLastReport,
			late: dto.late,
			orderNumber: dto.orderNumber ?? undefined,
			pin: pinOf(dto),
			pinnedVersionId: dto.pinnedVersionId ?? undefined,
			version: versionOf(dto),
			modelChanged: dto.modelChanged,
			...checkedFields(dto),
		})
	}

	// The answer to a change leaves out where the run stands in the queue.
	withStored(dto: CheckedQueueEntry): QueueEntry {
		return new QueueEntry({ ...this, status: dto.status, ...checkedFields(dto) })
	}

	get title(): string {
		return this.plateName ?? this.label ?? "Untitled print"
	}
}
