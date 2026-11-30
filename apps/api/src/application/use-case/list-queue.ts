import { DateTime, Effect, Option } from "effect"
import type { QueuedEntry } from "../../domain/models/queue-entry"
import type { BedRepository } from "../../domain/repositories/bed-repository"
import type { DbError } from "../../domain/repositories/db-error"
import { FilamentRepository } from "../../domain/repositories/filament-repository"
import type { FittedRepository } from "../../domain/repositories/fitted-repository"
import type { NozzleRepository } from "../../domain/repositories/nozzle-repository"
import type { OrderRepository } from "../../domain/repositories/order-repository"
import { PlateRepository } from "../../domain/repositories/plate-repository"
import type { QueueRepository } from "../../domain/repositories/queue-repository"
import { currentSetup, fittedSetups } from "../../domain/services/current-setup"
import { filamentWarnings } from "../../domain/services/filament-warnings"
import { estimateQueue } from "../../domain/services/queue-order"
import { readFitted } from "./read-fitted"
import { readQueue } from "./read-queue"

export const listQueue = (): Effect.Effect<
	ReadonlyArray<QueuedEntry>,
	DbError,
	| QueueRepository
	| OrderRepository
	| PlateRepository
	| FilamentRepository
	| FittedRepository
	| NozzleRepository
	| BedRepository
> =>
	Effect.gen(function* () {
		const plateRepository = yield* PlateRepository
		const filamentRepository = yield* FilamentRepository
		const entries = yield* readQueue
		const fitted = yield* readFitted
		const plates = new Map(
			(yield* plateRepository.findAll({})).map((plate) => [plate.id, plate] as const),
		)
		const filaments = new Map(
			(yield* filamentRepository.findAll()).map((filament) => [filament.key, filament] as const),
		)
		const now = yield* DateTime.nowAsDate

		return estimateQueue(entries, now, currentSetup(fitted), (entry) =>
			Option.match(
				Option.flatMap(entry.plateId, (id) => Option.fromNullishOr(plates.get(id))),
				{
					onNone: () => [],
					onSome: (plate) => filamentWarnings(plate, filaments, fittedSetups(fitted)),
				},
			),
		)
	}).pipe(Effect.withSpan("listQueue"))
