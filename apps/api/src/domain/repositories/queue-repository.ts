import { Context, type Effect, type Option } from "effect"
import type { PlateId } from "../models/plate-id"
import type { PrintPurpose } from "../models/print-job"
import type { PrintJobId } from "../models/print-job-id"
import type { QueueEntry, QueueEntryId, QueueEntryRecord } from "../models/queue-entry"
import type { DbError } from "./db-error"

export type NewQueueEntry = Pick<
	QueueEntry,
	| "id"
	| "minutes"
	| "purpose"
	| "orderId"
	| "dueOn"
	| "priority"
	| "status"
	| "printAnyway"
	| "notes"
	| "pinnedVersionId"
> & { readonly plateId: PlateId }

// A queue entry of a plate, and the print job that finished it.
export type QueueRun = Pick<QueueEntry, "createdAt"> & {
	readonly finishedBy: Option.Option<{ readonly id: PrintJobId; readonly createdAt: Date }>
}

// An absent key keeps the stored value.
export type QueueEntryPatch = Partial<
	Pick<
		QueueEntry,
		| "priority"
		| "dueOn"
		| "status"
		| "printJobId"
		| "notes"
		| "printAnyway"
		| "pinnedPlace"
		| "pinnedStartAt"
		| "pinnedVersionId"
		| "plateWashed"
		| "rightPlateOn"
		| "levelingOn"
		| "firstLayerWatched"
	>
>

export class QueueRepository extends Context.Service<
	QueueRepository,
	{
		// Held until the surrounding transaction ends. Take it before reading the plates, queue or plate runs to decide a write, so two writers cannot act on the same state.
		readonly lock: () => Effect.Effect<void, DbError>
		// Queued and printing entries, in no particular order, each with the due date stored on it.
		readonly findActive: () => Effect.Effect<ReadonlyArray<QueueEntryRecord>, DbError>
		readonly findById: (id: QueueEntryId) => Effect.Effect<Option.Option<QueueEntryRecord>, DbError>
		// The entries the job finished, and every entry of the plate, whatever its status.
		readonly findRuns: (print: {
			readonly printJobId: PrintJobId
			readonly plateId: Option.Option<PlateId>
		}) => Effect.Effect<ReadonlyArray<QueueRun>, DbError>
		// The purpose of each plate's newest run, whatever its status. A plate with no run is left out.
		readonly findLastPurposes: (
			plateIds: ReadonlyArray<PlateId>,
		) => Effect.Effect<ReadonlyMap<PlateId, PrintPurpose>, DbError>
		// A new entry starts with nothing ticked.
		readonly insert: (entries: ReadonlyArray<NewQueueEntry>) => Effect.Effect<void, DbError>
		readonly update: (id: QueueEntryId, patch: QueueEntryPatch) => Effect.Effect<void, DbError>
	}
>()("QueueRepository") {}
