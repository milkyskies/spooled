import { Effect, Option } from "effect"
import type { CheckedQueueEntry, QueueEntryId } from "../../domain/models/queue-entry"
import type { QueueEntryNotFound } from "../../domain/models/queue-entry-not-found"
import type { DbError } from "../../domain/repositories/db-error"
import type { OrderRepository } from "../../domain/repositories/order-repository"
import { PlateRepository } from "../../domain/repositories/plate-repository"
import type { QueueRepository } from "../../domain/repositories/queue-repository"
import { checkEntry } from "../../domain/services/check-queue-entry"
import { plateReadiness } from "../../domain/services/plate-readiness"
import { findQueueEntry } from "./find-queue-entry"
import { readReadinessBooks } from "./read-readiness-books"
import type { ReadinessServices } from "./readiness-services"

export const getQueueEntry = (
	id: QueueEntryId,
): Effect.Effect<
	CheckedQueueEntry,
	DbError | QueueEntryNotFound,
	QueueRepository | OrderRepository | PlateRepository | ReadinessServices
> =>
	Effect.gen(function* () {
		const plates = yield* PlateRepository
		const entry = yield* findQueueEntry(id)
		const plate = yield* Option.match(entry.plateId, {
			onNone: () => Effect.succeedNone,
			onSome: (plateId) => plates.findById(plateId),
		})

		if (Option.isNone(plate)) return checkEntry(entry, Option.none())

		const books = yield* readReadinessBooks

		return checkEntry(
			entry,
			Option.some(plateReadiness(plate.value, books, Option.some(entry.purpose))),
		)
	}).pipe(Effect.withSpan("getQueueEntry", { attributes: { "queue_entry.id": id } }))
