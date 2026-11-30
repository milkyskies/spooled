import { Array as Arr, Effect, Option } from "effect"
import type { QueueEntryId } from "../../domain/models/queue-entry"
import { QueueEntryNotFound } from "../../domain/models/queue-entry-not-found"
import { QueueRepository } from "../../domain/repositories/queue-repository"
import { dateEntries } from "./read-queue"

// One entry of any status, with the date it is due.
export const findQueueEntry = (id: QueueEntryId) =>
	Effect.gen(function* () {
		const queue = yield* QueueRepository
		const found = yield* queue.findById(id)
		const dated = Arr.head(yield* dateEntries(Option.toArray(found)))

		if (Option.isNone(dated)) {
			return yield* new QueueEntryNotFound({ id })
		}

		return dated.value
	})
