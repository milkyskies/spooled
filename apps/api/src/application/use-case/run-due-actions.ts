import { Cause, DateTime, Effect, Option } from "effect"
import type { Action } from "../../domain/models/action"
import { ActionRepository } from "../../domain/repositories/action-repository"
import { afterFailure } from "../../domain/services/action-outcome"
import { noteFailure } from "./failure-log"
import { reasonOf } from "./reason-of"
import { startQueuedPlate } from "./start-queued-plate"

// A server that stops mid-action leaves a lock that runs out after this long, and another worker then takes the action.
const lockSeconds = 120
const batch = 10

// The work of each kind, in words for what it did. A kind is not built until it is named here.
const perform = (action: Action) => {
	switch (action.kind) {
		case "move_queue_entry":
			return startQueuedPlate(action.subject).pipe(
				Effect.as("the queue entry for the plate is printing"),
			)
		default: {
			const _exhaustive: never = action.kind

			return _exhaustive
		}
	}
}

const attempt = (action: Action) =>
	Effect.gen(function* () {
		const repository = yield* ActionRepository
		const now = yield* DateTime.nowAsDate

		if (yield* repository.printIsOver(action.eventId)) {
			return yield* repository.finish(action.id, {
				state: "too_late",
				nextAttemptAt: Option.none(),
				lastError: Option.none(),
				result: Option.some("the print was no longer on the printer"),
			})
		}

		yield* perform(action).pipe(
			Effect.flatMap((result) =>
				repository.finish(action.id, {
					state: "done",
					nextAttemptAt: Option.none(),
					lastError: Option.none(),
					result: Option.some(result),
				}),
			),
			Effect.catchCauseIf(
				(cause) => !Cause.hasInterrupts(cause),
				(cause) =>
					noteFailure("actions", `run the action ${action.kind}`, cause, {
						actionId: action.id,
					}).pipe(
						Effect.andThen(
							repository.finish(action.id, {
								...afterFailure(action, now, reasonOf(cause)),
								result: Option.none(),
							}),
						),
					),
			),
		)
	}).pipe(Effect.withSpan("runAction", { attributes: { "action.kind": action.kind } }))

// Runs every action that is due once. A failure of one never stops the others, and calling it again changes nothing that is already done.
export const runDueActions = Effect.gen(function* () {
	const repository = yield* ActionRepository
	const due = yield* repository.claimDue(batch, lockSeconds)

	yield* Effect.forEach(due, attempt, { discard: true })
}).pipe(Effect.withSpan("runDueActions"))
