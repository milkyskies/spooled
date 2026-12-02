import { Effect } from "effect"
import { FilamentRepository } from "../../domain/repositories/filament-repository"
import { PrinterSlotRepository } from "../../domain/repositories/printer-slot-repository"
import { colourNames } from "../../domain/services/colour-names"

export const getColourNames = Effect.gen(function* () {
	const filaments = yield* (yield* FilamentRepository).findAll()
	const slots = yield* (yield* PrinterSlotRepository).findAll()

	return colourNames(filaments, slots)
}).pipe(Effect.withSpan("getColourNames"))
