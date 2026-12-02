import { Effect } from "effect"
import type { DbError } from "../../domain/repositories/db-error"
import { FilamentRepository } from "../../domain/repositories/filament-repository"
import { PrinterSlotRepository } from "../../domain/repositories/printer-slot-repository"
import { slotMismatches } from "../../domain/services/slot-mismatch"

export const getSlotMismatches = Effect.gen(function* () {
	const slots = yield* (yield* PrinterSlotRepository).findAll()
	const filaments = yield* (yield* FilamentRepository).findAll()

	return slotMismatches(slots, filaments)
}).pipe(Effect.withSpan("getSlotMismatches"))
