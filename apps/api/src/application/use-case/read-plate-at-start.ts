import { Effect, Option } from "effect"
import type { RunStart } from "../../domain/models/run-start"
import { FilamentRepository } from "../../domain/repositories/filament-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { judgePlate } from "../../domain/services/judge-plate"
import { matchPrintedPlate } from "./match-printed-plate"

// Read under the queue lock, which every change of a plate takes, so the plate and its grams are of one moment.
export const readPlateAtStart = (plateName: string, start: RunStart) =>
	Effect.gen(function* () {
		const transactor = yield* Transactor
		const filamentRepository = yield* FilamentRepository
		const [match, filaments] = yield* transactor.run(
			Effect.all([
				matchPrintedPlate(Option.some(plateName), Option.none()),
				filamentRepository.findAll(),
			]),
		)

		return judgePlate({
			match,
			plateName,
			start,
			filaments: new Map(filaments.map((filament) => [filament.key, filament])),
		})
	}).pipe(Effect.withSpan("readPlateAtStart", { attributes: { "plate.name": plateName } }))
