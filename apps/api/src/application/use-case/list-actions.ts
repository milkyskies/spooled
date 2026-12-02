import { Effect, Schema } from "effect"
import { type Action, ActionState } from "../../domain/models/action"
import { ActionRepository } from "../../domain/repositories/action-repository"
import type { DbError } from "../../domain/repositories/db-error"

export const ListActionsInput = Schema.Struct({
	states: Schema.optionalKey(Schema.Array(ActionState)).annotate({
		description:
			"Only actions in these states. Omit it for every action. gave_up is the one that needs the owner. too_late means the print was no longer on the printer, so nothing is left to do.",
	}),
})
export type ListActionsInput = typeof ListActionsInput.Type

export const listActions = (
	input: ListActionsInput,
): Effect.Effect<ReadonlyArray<Action>, DbError, ActionRepository> =>
	Effect.gen(function* () {
		const repository = yield* ActionRepository

		return yield* repository.findAll(input)
	}).pipe(Effect.withSpan("listActions"))
