import { Effect, Schema } from "effect"
import {
	type WorkshopItem,
	WorkshopItemKind,
	WorkshopItemLevel,
} from "../../domain/models/workshop-item"
import type { DbError } from "../../domain/repositories/db-error"
import { WorkshopItemRepository } from "../../domain/repositories/workshop-item-repository"

export const ListWorkshopItemsInput = Schema.Struct({
	kind: Schema.optionalKey(WorkshopItemKind),
	level: Schema.optionalKey(WorkshopItemLevel),
})
export type ListWorkshopItemsInput = typeof ListWorkshopItemsInput.Type

export const listWorkshopItems = (
	input: ListWorkshopItemsInput,
): Effect.Effect<ReadonlyArray<WorkshopItem>, DbError, WorkshopItemRepository> =>
	Effect.gen(function* () {
		const items = yield* WorkshopItemRepository

		return yield* items.findAll(input)
	}).pipe(Effect.withSpan("listWorkshopItems"))
