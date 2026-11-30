import { DateTime, Effect } from "effect"
import type { QueuedEntry } from "../../domain/models/queue-entry"
import type { BedRepository } from "../../domain/repositories/bed-repository"
import type { DbError } from "../../domain/repositories/db-error"
import type { FittedRepository } from "../../domain/repositories/fitted-repository"
import type { NozzleRepository } from "../../domain/repositories/nozzle-repository"
import type { OrderRepository } from "../../domain/repositories/order-repository"
import type { QueueRepository } from "../../domain/repositories/queue-repository"
import { currentSetup } from "../../domain/services/current-setup"
import { estimateQueue } from "../../domain/services/queue-order"
import { readFitted } from "./read-fitted"
import { readQueue } from "./read-queue"

export const listQueue = (): Effect.Effect<
	ReadonlyArray<QueuedEntry>,
	DbError,
	QueueRepository | OrderRepository | FittedRepository | NozzleRepository | BedRepository
> =>
	Effect.gen(function* () {
		const entries = yield* readQueue
		const fitted = yield* readFitted
		const now = yield* DateTime.nowAsDate

		return estimateQueue(entries, now, currentSetup(fitted))
	}).pipe(Effect.withSpan("listQueue"))
