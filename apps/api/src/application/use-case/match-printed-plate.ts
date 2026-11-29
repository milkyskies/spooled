import { Effect, Option } from "effect"
import type { DesignId } from "../../domain/models/design"
import { PlateRepository } from "../../domain/repositories/plate-repository"
import { QueueRepository } from "../../domain/repositories/queue-repository"
import { matchPlate, PlateMatch } from "../../domain/services/match-plate"

// Takes the queue lock first, so two runs of one plate set cannot both count themselves as the run that completes it.
export const matchPrintedPlate = (
	plateName: Option.Option<string>,
	designId: Option.Option<DesignId>,
) =>
	Effect.gen(function* () {
		const plates = yield* PlateRepository
		const queue = yield* QueueRepository

		if (Option.isNone(plateName)) return PlateMatch.Unmatched()

		yield* queue.lock()

		const name = plateName.value

		return matchPlate(yield* plates.findAll({ name }), { name, designId })
	})
