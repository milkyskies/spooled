import { Effect, Option } from "effect"
import { QueueRepository } from "../../domain/repositories/queue-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { PlateMatch } from "../../domain/services/match-plate"
import { matchPrintedPlate } from "./match-printed-plate"
import { readQueue } from "./read-queue"

// Runs inside one transaction under the queue lock, which matching the plate takes.
const start = (plateName: string) =>
	Effect.gen(function* () {
		const queue = yield* QueueRepository
		const match = yield* matchPrintedPlate(Option.some(plateName), Option.none())

		if (!PlateMatch.$is("Matched")(match)) return

		const waiting = (yield* readQueue).filter((entry) =>
			Option.contains(entry.plateId, match.plate.id),
		)

		// The printer runs one print at a time, so an entry already printing is this run, as after a restart.
		if (waiting.some((entry) => entry.status === "printing")) return

		const [first] = waiting

		if (first === undefined) return

		yield* queue.update(first.id, { status: "printing" })
	})

// Marks the first queued entry for a plate that has started on the printer as printing.
export const startQueuedPlate = (plateName: string) =>
	Effect.gen(function* () {
		const transactor = yield* Transactor

		yield* transactor.run(start(plateName))
	}).pipe(Effect.withSpan("startQueuedPlate", { attributes: { "plate.name": plateName } }))
