import { Effect, Option } from "effect"
import type { PrintJobId, PrintOutcome } from "../../domain/models/print-job"
import { QueueRepository } from "../../domain/repositories/queue-repository"
import { PlateMatch } from "../../domain/services/match-plate"
import { readQueue } from "./read-queue"

// A successful run finishes the first entry waiting for its plate. Any other run leaves that plate still to print, so an entry marked printing goes back to queued.
export const advanceQueue = ({
	match,
	outcome,
	printJobId,
}: {
	readonly match: PlateMatch
	readonly outcome: PrintOutcome
	readonly printJobId: PrintJobId
}) =>
	Effect.gen(function* () {
		const queue = yield* QueueRepository

		if (!PlateMatch.$is("Matched")(match)) return

		const waiting = (yield* readQueue).filter((entry) =>
			Option.contains(entry.plateId, match.plate.id),
		)

		if (outcome === "success") {
			const [first] = waiting

			if (first === undefined) return

			return yield* queue.update(first.id, {
				status: "done",
				printJobId: Option.some(printJobId),
			})
		}

		const interrupted = waiting.find((entry) => entry.status === "printing")

		if (interrupted === undefined) return

		yield* queue.update(interrupted.id, { status: "queued" })
	})
