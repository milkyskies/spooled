import { DateTime, Effect, Option } from "effect"
import type { AmsUnitName } from "../../domain/models/ams-unit"
import { PrinterSlotRepository } from "../../domain/repositories/printer-slot-repository"
import { SpoolRepository } from "../../domain/repositories/spool-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { japanDate } from "../../domain/services/japan-date"

// Dates every spool that sits in a slot of a unit whose drying cycle just ended. The spool in the slot at the end is the one dried, even when it was moved during the cycle.
export const stampDriedSpools = (units: ReadonlyArray<AmsUnitName>) =>
	Effect.gen(function* () {
		const slots = yield* PrinterSlotRepository
		const spools = yield* SpoolRepository
		const transactor = yield* Transactor
		const today = japanDate(DateTime.toDateUtc(yield* DateTime.now))
		const dried = (yield* slots.findAll()).flatMap(({ slot, spoolId }) =>
			units.some((unit) => slot.startsWith(`${unit}-`)) ? Option.toArray(spoolId) : [],
		)

		yield* transactor.run(
			Effect.forEach(dried, (id) => spools.update(id, { lastDriedOn: Option.some(today) }), {
				discard: true,
			}),
		)
	}).pipe(Effect.withSpan("stampDriedSpools"))
