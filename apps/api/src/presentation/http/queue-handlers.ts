import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { addQueueEntry } from "../../application/use-case/add-queue-entry"
import { listQueue } from "../../application/use-case/list-queue"
import { planQueue } from "../../application/use-case/plan-queue"
import { updateQueueEntry } from "../../application/use-case/update-queue-entry"
import { Api } from "./api"

export const QueueHandlersLive = HttpApiBuilder.group(Api, "queue", (handlers) =>
	handlers
		.handle("listQueue", () => listQueue({}).pipe(Effect.orDie))
		.handle("planQueue", () => planQueue({}).pipe(Effect.orDie))
		.handle("addQueueEntry", ({ payload }) =>
			addQueueEntry(payload).pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		)
		.handle("updateQueueEntry", ({ params, payload }) =>
			updateQueueEntry({ ...params, ...payload }).pipe(
				Effect.catchTag("DbError", (error) => Effect.die(error)),
			),
		),
)
