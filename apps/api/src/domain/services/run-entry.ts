import { Option } from "effect"
import type { PlateId } from "../models/plate-id"
import type { QueueEntryRecord } from "../models/queue-entry"

// The entry a run of a plate was for, however the run ended: the one marked printing, or else the first one queued. Takes the waiting entries in queue order.
export const runEntry = (
	waiting: ReadonlyArray<QueueEntryRecord>,
	plateId: PlateId,
): Option.Option<QueueEntryRecord> => {
	const ofPlate = waiting.filter((entry) => Option.contains(entry.plateId, plateId))

	return Option.fromUndefinedOr(ofPlate.find((entry) => entry.status === "printing") ?? ofPlate[0])
}
