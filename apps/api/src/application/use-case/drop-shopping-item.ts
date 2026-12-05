import { DateTime, Effect, Option, Schema } from "effect"
import { type ShoppingItem, ShoppingItemId } from "../../domain/models/shopping-item"
import {
	type ShoppingItemNotFound,
	ShoppingItemSettled,
} from "../../domain/models/shopping-item-errors"
import {
	ShoppingItemRepository,
	type ShoppingItemWriteError,
} from "../../domain/repositories/shopping-item-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { lockShoppingItem, updatedOrMissing } from "./shopping-lock"

export const DropShoppingItemInput = Schema.Struct({
	id: ShoppingItemId.annotate({ description: "The id of the item, from ListShoppingList." }),
})
export type DropShoppingItemInput = typeof DropShoppingItemInput.Type

const store = (input: DropShoppingItemInput) =>
	Effect.gen(function* () {
		const items = yield* ShoppingItemRepository
		const { item, designId } = yield* lockShoppingItem(input.id)

		if (item.state === "dropped") return item

		if (item.state === "bought") {
			return yield* new ShoppingItemSettled({ name: item.name, state: item.state })
		}

		const now = DateTime.toDateUtc(yield* DateTime.now)

		return yield* items
			.update(item.id, { ...item, designId, state: "dropped", settledAt: Option.some(now) })
			.pipe(updatedOrMissing(item.id))
	})

export const dropShoppingItem = (
	input: DropShoppingItemInput,
): Effect.Effect<
	ShoppingItem,
	ShoppingItemWriteError | ShoppingItemNotFound | ShoppingItemSettled,
	ShoppingItemRepository | Transactor
> =>
	Effect.gen(function* () {
		const transactor = yield* Transactor

		return yield* transactor.run(store(input))
	}).pipe(Effect.withSpan("dropShoppingItem", { attributes: { "shopping_item.id": input.id } }))
