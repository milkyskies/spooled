import { Effect } from "effect"
import type { QueueEntryId } from "../../domain/models/queue-entry"
import { readRunToStart } from "./read-run-to-start"
import { startPrint } from "./start-print"

export const startQueuedRun = (id: QueueEntryId) =>
	readRunToStart(id).pipe(Effect.flatMap(startPrint))
