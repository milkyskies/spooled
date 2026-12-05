import { Effect, Option } from "effect"
import type { QueueEntryId } from "../../domain/models/queue-entry"
import { QueueRepository } from "../../domain/repositories/queue-repository"

// Marks the queue entry of a run spooled started as printing, while it still waits. Runs inside the transaction that saves the run's start.
export const startLinkedEntry = (entryId: QueueEntryId) =>
	Effect.gen(function* () {
		const queue = yield* QueueRepository

		yield* queue.lock()

		const entry = yield* queue.findById(entryId)

		if (!Option.exists(entry, ({ status }) => status === "queued")) return

		yield* queue.update(entryId, { status: "printing" })
	}).pipe(Effect.withSpan("startLinkedEntry", { attributes: { "queue_entry.id": entryId } }))
