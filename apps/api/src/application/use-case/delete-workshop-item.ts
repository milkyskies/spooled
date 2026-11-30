import { Effect, Option, Schema } from "effect"
import { type WorkshopItem, WorkshopItemId } from "../../domain/models/workshop-item"
import { WorkshopItemNotFound } from "../../domain/models/workshop-item-not-found"
import type { DbError } from "../../domain/repositories/db-error"
import { WorkshopItemRepository } from "../../domain/repositories/workshop-item-repository"

export const DeleteWorkshopItemInput = Schema.Struct({
	id: WorkshopItemId.annotate({ description: "The id of the item, from ListWorkshopItems." }),
})
export type DeleteWorkshopItemInput = typeof DeleteWorkshopItemInput.Type

export const deleteWorkshopItem = (
	input: DeleteWorkshopItemInput,
): Effect.Effect<WorkshopItem, DbError | WorkshopItemNotFound, WorkshopItemRepository> =>
	Effect.gen(function* () {
		const items = yield* WorkshopItemRepository
		const removed = yield* items.remove(input.id)

		if (Option.isNone(removed)) {
			return yield* new WorkshopItemNotFound({ id: input.id })
		}

		return removed.value
	}).pipe(Effect.withSpan("deleteWorkshopItem", { attributes: { "workshop_item.id": input.id } }))
