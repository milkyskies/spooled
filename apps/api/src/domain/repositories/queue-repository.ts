import { Context, type Effect, type Option } from "effect"
import type { QueueEntry, QueueEntryId, QueueEntryRecord } from "../models/queue-entry"
import type { DbError } from "./db-error"

export type NewQueueEntry = Pick<
	QueueEntry,
	| "id"
	| "plateId"
	| "label"
	| "minutes"
	| "purpose"
	| "orderId"
	| "dueOn"
	| "priority"
	| "status"
	| "printAnyway"
	| "notes"
>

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
		// A new entry starts with nothing ticked.
		readonly insert: (entries: ReadonlyArray<NewQueueEntry>) => Effect.Effect<void, DbError>
		readonly update: (id: QueueEntryId, patch: QueueEntryPatch) => Effect.Effect<void, DbError>
	}
>()("QueueRepository") {}
