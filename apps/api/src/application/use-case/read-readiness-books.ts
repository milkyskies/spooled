import { Effect } from "effect"
import { FilamentRepository } from "../../domain/repositories/filament-repository"
import { PrinterSlotRepository } from "../../domain/repositories/printer-slot-repository"
import { SpoolRepository } from "../../domain/repositories/spool-repository"
import { TaskRepository } from "../../domain/repositories/task-repository"
import type { ReadinessBooks } from "../../domain/services/plate-readiness"
import { readFitted } from "./read-fitted"

// Read once for a request, however many plates it checks.
export const readReadinessBooks = Effect.gen(function* () {
	const filamentRepository = yield* FilamentRepository
	const spools = yield* SpoolRepository
	const tasks = yield* TaskRepository
	const slots = yield* PrinterSlotRepository
	const fitted = yield* readFitted
	const filaments = yield* filamentRepository.findAll()

	return {
		fitted,
		filaments: new Map(filaments.map((filament) => [filament.key, filament])),
		spools: yield* spools.findAll({}),
		slots: yield* slots.findAll(),
		tasks: yield* tasks.findAll({ state: "unfinished" }),
	} satisfies ReadinessBooks
}).pipe(Effect.withSpan("readReadinessBooks"))
