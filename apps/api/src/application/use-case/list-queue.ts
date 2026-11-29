import { DateTime, Effect } from "effect"
import type { QueuedEntry } from "../../domain/models/queue-entry"
import type { DbError } from "../../domain/repositories/db-error"
import type { OrderRepository } from "../../domain/repositories/order-repository"
import type { QueueRepository } from "../../domain/repositories/queue-repository"
import { estimateQueue } from "../../domain/services/queue-order"
import { readQueue } from "./read-queue"

export const listQueue = (
	_input: Record<string, never>,
): Effect.Effect<ReadonlyArray<QueuedEntry>, DbError, QueueRepository | OrderRepository> =>
	Effect.gen(function* () {
		const entries = yield* readQueue
		const now = yield* DateTime.nowAsDate

		return estimateQueue(entries, now)
	}).pipe(Effect.withSpan("listQueue"))
