import { Effect, Layer, Option, Ref } from "effect"
import { PlateClearance, unknownClearance } from "../../domain/models/plate-clearance"
import {
	type PlateClearanceChange,
	PlateClearanceRepository,
} from "../../domain/repositories/plate-clearance-repository"

// Keeps the whole log, so a test can read who changed the state.
export const makePlateClearance = Effect.gen(function* () {
	const log = yield* Ref.make<ReadonlyArray<PlateClearanceChange>>([])

	const live = Layer.succeed(PlateClearanceRepository, {
		current: () =>
			Ref.get(log).pipe(
				Effect.map((changes) => {
					const last = changes.at(-1)

					return last === undefined
						? unknownClearance
						: new PlateClearance({
								state: last.state,
								clearedBy: last.clearedBy,
								changedAt: Option.some(last.at),
							})
				}),
			),
		record: (change) => Ref.update(log, (changes) => [...changes, change]),
	})

	return { log, live }
})
