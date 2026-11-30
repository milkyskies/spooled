import { Effect, Option } from "effect"
import type { PrintOutcome } from "../../domain/models/print-job"
import type { PrintJobId } from "../../domain/models/print-job-id"
import type { QueueEntryRecord } from "../../domain/models/queue-entry"
import { QueueRepository } from "../../domain/repositories/queue-repository"

export const advanceQueue = ({
	entry,
	outcome,
	printJobId,
}: {
	readonly entry: QueueEntryRecord
	readonly outcome: PrintOutcome
	readonly printJobId: PrintJobId
}) =>
	Effect.gen(function* () {
		const queue = yield* QueueRepository

		if (outcome === "success") {
			return yield* queue.update(entry.id, { status: "done", printJobId: Option.some(printJobId) })
		}

		// The plate is still to print, so its entry waits again.
		if (entry.status === "printing") {
			yield* queue.update(entry.id, { status: "queued" })
		}
	})
