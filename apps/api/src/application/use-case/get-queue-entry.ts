import { Array as Arr, Effect, Option } from "effect"
import type { QueueEntryId, QueueEntryRecord } from "../../domain/models/queue-entry"
import { QueueEntryNotFound } from "../../domain/models/queue-entry-not-found"
import type { DbError } from "../../domain/repositories/db-error"
import type { OrderRepository } from "../../domain/repositories/order-repository"
import { QueueRepository } from "../../domain/repositories/queue-repository"
import { dateEntries } from "./read-queue"

export const getQueueEntry = (
	id: QueueEntryId,
): Effect.Effect<
	QueueEntryRecord,
	DbError | QueueEntryNotFound,
	QueueRepository | OrderRepository
> =>
	Effect.gen(function* () {
		const queue = yield* QueueRepository
		const found = yield* queue.findById(id)
		const dated = Arr.head(yield* dateEntries(Option.toArray(found)))

		if (Option.isNone(dated)) {
			return yield* new QueueEntryNotFound({ id })
		}

		return dated.value
	}).pipe(Effect.withSpan("getQueueEntry", { attributes: { "queue_entry.id": id } }))
