import { Effect } from "effect"
import { PlateClearanceRepository } from "../../domain/repositories/plate-clearance-repository"

export const getPlateClearance = Effect.gen(function* () {
	const clearances = yield* PlateClearanceRepository

	return yield* clearances.current()
}).pipe(Effect.withSpan("getPlateClearance"))
