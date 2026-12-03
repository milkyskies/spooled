import { DateTime, Effect, Option } from "effect"
import { PlateNotMarkedCleared } from "../../domain/models/plate-clearance"
import { PlateClearanceRepository } from "../../domain/repositories/plate-clearance-repository"
import { CurrentActor } from "../../domain/services/current-actor"

// The owner's tap on the printer card. It is accepted while the printer is offline, because it changes only spooled's state.
export const clearPlate = Effect.gen(function* () {
	const clearances = yield* PlateClearanceRepository
	const actor = yield* CurrentActor

	yield* clearances.record({
		state: "cleared",
		clearedBy: Option.some({ kind: "owner" }),
		at: yield* DateTime.nowAsDate,
		sender: actor.name,
	})

	return yield* clearances.current()
}).pipe(Effect.withSpan("clearPlate"))

// Undoes a tap made by mistake. Once a print has started the plate is in use, and there is nothing to undo.
export const undoPlateClear = Effect.gen(function* () {
	const clearances = yield* PlateClearanceRepository
	const actor = yield* CurrentActor
	const current = yield* clearances.current()

	if (current.state !== "cleared") return yield* new PlateNotMarkedCleared()

	yield* clearances.record({
		state: "not_cleared",
		clearedBy: Option.none(),
		at: yield* DateTime.nowAsDate,
		sender: actor.name,
	})

	return yield* clearances.current()
}).pipe(Effect.withSpan("undoPlateClear"))
