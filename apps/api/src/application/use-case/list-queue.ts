import { DateTime, Effect, Option } from "effect"
import type { QueuedEntry } from "../../domain/models/queue-entry"
import type { DbError } from "../../domain/repositories/db-error"
import type { OrderRepository } from "../../domain/repositories/order-repository"
import { PlateRepository } from "../../domain/repositories/plate-repository"
import type { QueueRepository } from "../../domain/repositories/queue-repository"
import { checkEntries } from "../../domain/services/check-queue-entry"
import { currentSetup, fittedSetups } from "../../domain/services/current-setup"
import { filamentWarnings } from "../../domain/services/filament-warnings"
import { estimateQueue } from "../../domain/services/queue-order"
import { readQueue } from "./read-queue"
import { readReadinessBooks } from "./read-readiness-books"
import type { ReadinessServices } from "./readiness-services"

export const listQueue = (): Effect.Effect<
	ReadonlyArray<QueuedEntry>,
	DbError,
	QueueRepository | OrderRepository | PlateRepository | ReadinessServices
> =>
	Effect.gen(function* () {
		const plateRepository = yield* PlateRepository
		const entries = yield* readQueue
		const books = yield* readReadinessBooks
		const plates = yield* plateRepository.findAll({})
		const byId = new Map(plates.map((plate) => [plate.id, plate]))
		const setups = fittedSetups(books.fitted)
		const now = yield* DateTime.nowAsDate

		return estimateQueue(
			checkEntries(entries, plates, books),
			now,
			currentSetup(books.fitted),
			(entry) =>
				Option.match(
					Option.flatMap(entry.plateId, (id) => Option.fromUndefinedOr(byId.get(id))),
					{
						onNone: () => [],
						onSome: (plate) => filamentWarnings(plate, books.filaments, setups),
					},
				),
		)
	}).pipe(Effect.withSpan("listQueue"))
