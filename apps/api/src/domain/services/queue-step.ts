import { Data, Option } from "effect"
import type { PlateId } from "../models/plate-id"
import type { PrintOutcome } from "../models/print-job"
import type { QueueEntryRecord } from "../models/queue-entry"

// What one run of a plate does to the queue.
export type QueueStep = Data.TaggedEnum<{
	Complete: { readonly entry: QueueEntryRecord }
	// The plate is still to print, so its entry waits again.
	Requeue: { readonly entry: QueueEntryRecord }
	Leave: Record<never, never>
}>
export const QueueStep = Data.taggedEnum<QueueStep>()

// A successful run finishes the entry marked printing for its plate, or else the first one queued. Takes the waiting entries in queue order.
export const queueStep = (
	waiting: ReadonlyArray<QueueEntryRecord>,
	{ plateId, outcome }: { readonly plateId: PlateId; readonly outcome: PrintOutcome },
): QueueStep => {
	const ofPlate = waiting.filter((entry) => Option.contains(entry.plateId, plateId))
	const printing = ofPlate.find((entry) => entry.status === "printing")

	if (outcome === "success") {
		const finished = printing ?? ofPlate[0]

		return finished === undefined ? QueueStep.Leave() : QueueStep.Complete({ entry: finished })
	}

	return printing === undefined ? QueueStep.Leave() : QueueStep.Requeue({ entry: printing })
}
