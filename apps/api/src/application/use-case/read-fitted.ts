import { Effect } from "effect"
import { BedRepository } from "../../domain/repositories/bed-repository"
import { FittedRepository } from "../../domain/repositories/fitted-repository"
import { NozzleRepository } from "../../domain/repositories/nozzle-repository"
import { describeFitted } from "../../domain/services/describe-fitted"
import { bedPosition } from "../../domain/services/match-fitted"

export const readFitted = Effect.gen(function* () {
	const fitted = yield* FittedRepository
	const nozzles = yield* NozzleRepository
	const beds = yield* BedRepository

	return describeFitted(
		{ nozzles: yield* fitted.findNozzles(), bed: bedPosition(yield* fitted.findBed()) },
		yield* nozzles.findAll(),
		yield* beds.findAll(),
	)
})
