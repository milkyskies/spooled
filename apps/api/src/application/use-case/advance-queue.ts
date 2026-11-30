import { Effect, Option } from "effect"
import type { PrintJobId } from "../../domain/models/print-job"
import { QueueRepository } from "../../domain/repositories/queue-repository"
import { QueueStep } from "../../domain/services/queue-step"

export const advanceQueue = (step: QueueStep, printJobId: PrintJobId) =>
	Effect.gen(function* () {
		const queue = yield* QueueRepository

		yield* QueueStep.$match(step, {
			Complete: ({ entry }) =>
				queue.update(entry.id, { status: "done", printJobId: Option.some(printJobId) }),
			Requeue: ({ entry }) => queue.update(entry.id, { status: "queued" }),
			Leave: () => Effect.void,
		})
	})
