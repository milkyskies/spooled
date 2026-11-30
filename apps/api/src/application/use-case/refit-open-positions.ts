import { Effect } from "effect"
import { BedRepository } from "../../domain/repositories/bed-repository"
import { FittedRepository } from "../../domain/repositories/fitted-repository"
import { NozzleRepository } from "../../domain/repositories/nozzle-repository"
import {
	allNozzlePositions,
	bedPosition,
	fillOpenBed,
	fillOpenNozzles,
} from "../../domain/services/match-fitted"

// A nozzle recorded, changed or set free can be the answer for a position the printer has already reported.
export const refitOpenNozzles = Effect.gen(function* () {
	const fitted = yield* FittedRepository
	const nozzles = yield* NozzleRepository
	const positions = allNozzlePositions(yield* fitted.findNozzles())

	yield* fitted.saveNozzles(fillOpenNozzles(positions, yield* nozzles.findAll()))
})

export const refitOpenBed = Effect.gen(function* () {
	const fitted = yield* FittedRepository
	const beds = yield* BedRepository
	const position = bedPosition(yield* fitted.findBed())

	yield* fitted.saveBed(fillOpenBed(position, yield* beds.findAll()))
})
