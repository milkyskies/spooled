import { Effect } from "effect"
import type { QueueEntryRecord } from "../../domain/models/queue-entry"
import { OrderRepository } from "../../domain/repositories/order-repository"
import { QueueRepository } from "../../domain/repositories/queue-repository"
import { inQueueOrder, withDueDates } from "../../domain/services/queue-order"

export const dateEntries = (entries: ReadonlyArray<QueueEntryRecord>) =>
	Effect.gen(function* () {
		const orders = yield* OrderRepository
		const paid = yield* orders.findAll({ status: "paid" })

		return withDueDates(entries, paid)
	})

// Queued and printing entries in queue order, each with the date it is due.
export const readQueue = Effect.gen(function* () {
	const queue = yield* QueueRepository
	const entries = yield* queue.findActive()

	return inQueueOrder(yield* dateEntries(entries))
})
