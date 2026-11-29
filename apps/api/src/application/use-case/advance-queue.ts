import { Effect, Option } from "effect"
import type { PrintJobId, PrintOutcome } from "../../domain/models/print-job"
import { QueueRepository } from "../../domain/repositories/queue-repository"
import { PlateMatch } from "../../domain/services/match-plate"
import { readQueue } from "./read-queue"

// A successful run finishes the entry marked printing for its plate, or else the first one queued. Any other run leaves that plate still to print, so the printing entry goes back to queued.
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

		const printing = waiting.find((entry) => entry.status === "printing")

		if (outcome === "success") {
			const finished = printing ?? waiting[0]

			if (finished === undefined) return

			return yield* queue.update(finished.id, {
				status: "done",
				printJobId: Option.some(printJobId),
			})
		}

		if (printing === undefined) return

		yield* queue.update(printing.id, { status: "queued" })
	})
