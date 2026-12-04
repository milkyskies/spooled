import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { addQueueEntry } from "../../application/use-case/add-queue-entry"
import { listOwedPrints } from "../../application/use-case/list-owed-prints"
import { getQueueDay, listQueue } from "../../application/use-case/list-queue"
import { planQueue } from "../../application/use-case/plan-queue"
import { updateQueueEntry } from "../../application/use-case/update-queue-entry"
import { Api } from "./api"
import { httpFailure } from "./http-failure"

export const QueueHandlersLive = HttpApiBuilder.group(Api, "queue", (handlers) =>
	handlers
		.handle("listQueue", () => listQueue().pipe(Effect.mapError(httpFailure)))
		.handle("getQueueDay", () => getQueueDay().pipe(Effect.mapError(httpFailure)))
		.handle("listOwedPrints", () => listOwedPrints().pipe(Effect.mapError(httpFailure)))
		.handle("planQueue", () => planQueue().pipe(Effect.mapError(httpFailure)))
		.handle("addQueueEntry", ({ payload }) =>
			addQueueEntry(payload).pipe(Effect.mapError(httpFailure)),
		)
		.handle("updateQueueEntry", ({ params, payload }) =>
			updateQueueEntry({ ...params, ...payload }).pipe(Effect.mapError(httpFailure)),
		),
)
