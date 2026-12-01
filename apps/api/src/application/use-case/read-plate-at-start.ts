import { Effect, Option } from "effect"
import type { RunStart } from "../../domain/models/run-start"
import { Transactor } from "../../domain/repositories/transactor"
import { judgePlate } from "../../domain/services/judge-plate"
import { matchPrintedPlate } from "./match-printed-plate"

// Read under the queue lock, which every change of a plate takes, so the plate and its grams are of one moment.
export const readPlateAtStart = (plateName: string, start: RunStart) =>
	Effect.gen(function* () {
		const transactor = yield* Transactor
		const match = yield* transactor.run(matchPrintedPlate(Option.some(plateName), Option.none()))

		return judgePlate(match, plateName, start)
	}).pipe(Effect.withSpan("readPlateAtStart", { attributes: { "plate.name": plateName } }))
