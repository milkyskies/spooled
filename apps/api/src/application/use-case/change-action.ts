import { Effect, Option, Schema } from "effect"
import { type Action, ActionId } from "../../domain/models/action"
import { ActionCannotChange, ActionNotFound } from "../../domain/models/action-errors"
import { ActionRepository } from "../../domain/repositories/action-repository"
import type { DbError } from "../../domain/repositories/db-error"

export const ChangeActionInput = Schema.Struct({ id: ActionId })
export type ChangeActionInput = typeof ChangeActionInput.Type

const change = (change: "retry" | "skip") => (input: ChangeActionInput) =>
	Effect.gen(function* () {
		const repository = yield* ActionRepository
		const changed = yield* change === "retry"
			? repository.reopen(input.id)
			: repository.cancel(input.id)

		if (Option.isSome(changed)) return changed.value

		const found = yield* repository.findById(input.id)

		if (Option.isNone(found)) return yield* new ActionNotFound({ id: input.id })

		return yield* new ActionCannotChange({ id: input.id, state: found.value.state, change })
	}).pipe(Effect.withSpan(change === "retry" ? "retryAction" : "skipAction"))

type ChangeError = DbError | ActionNotFound | ActionCannotChange

// Starts a new round of attempts for an action that gave up or came too late.
export const retryAction: (
	input: ChangeActionInput,
) => Effect.Effect<Action, ChangeError, ActionRepository> = change("retry")

// Ends an action that has not ended, as cancelled.
export const skipAction: (
	input: ChangeActionInput,
) => Effect.Effect<Action, ChangeError, ActionRepository> = change("skip")
