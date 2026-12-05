import { Effect, Option } from "effect"
import type { DesignId } from "../../domain/models/design"
import type { PlateId } from "../../domain/models/plate-id"
import { PlateRepository } from "../../domain/repositories/plate-repository"
import { QueueRepository } from "../../domain/repositories/queue-repository"
import { matchPlate, PlateMatch } from "../../domain/services/match-plate"

// Takes the queue lock first, so two runs of one plate set cannot both count themselves as the run that completes it. A plate id, known for a run spooled started, wins over the name.
export const matchPrintedPlate = (
	plateName: Option.Option<string>,
	designId: Option.Option<DesignId>,
	plateId: Option.Option<PlateId> = Option.none(),
) =>
	Effect.gen(function* () {
		const plates = yield* PlateRepository
		const queue = yield* QueueRepository

		if (Option.isSome(plateId)) {
			yield* queue.lock()

			return Option.match(yield* plates.findById(plateId.value), {
				onNone: () => PlateMatch.Unmatched(),
				onSome: (plate) => PlateMatch.Matched({ plate }),
			})
		}

		if (Option.isNone(plateName)) return PlateMatch.Unmatched()

		yield* queue.lock()

		const name = plateName.value

		return matchPlate(yield* plates.findAll({ name }), { name, designId })
	})
