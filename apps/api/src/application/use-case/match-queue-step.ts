import { Effect } from "effect"
import type { PrintOutcome } from "../../domain/models/print-job"
import { PlateMatch } from "../../domain/services/match-plate"
import { QueueStep, queueStep } from "../../domain/services/queue-step"
import { readQueue } from "./read-queue"

// Matching the plate takes the queue lock, so the entry picked here is still waiting when the run is stored.
export const matchQueueStep = (match: PlateMatch, outcome: PrintOutcome) =>
	Effect.gen(function* () {
		if (!PlateMatch.$is("Matched")(match)) return QueueStep.Leave()

		return queueStep(yield* readQueue, { plateId: match.plate.id, outcome })
	})
