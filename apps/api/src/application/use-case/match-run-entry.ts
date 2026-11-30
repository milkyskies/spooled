import { Effect, Option } from "effect"
import { PlateMatch } from "../../domain/services/match-plate"
import { runEntry } from "../../domain/services/run-entry"
import { readQueue } from "./read-queue"

// Matching the plate takes the queue lock, so the entry picked here is still waiting when the run is stored.
export const matchRunEntry = (match: PlateMatch) =>
	Effect.gen(function* () {
		if (!PlateMatch.$is("Matched")(match)) return Option.none()

		return runEntry(yield* readQueue, match.plate.id)
	})
