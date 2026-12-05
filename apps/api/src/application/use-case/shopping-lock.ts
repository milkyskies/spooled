import { Effect, Option } from "effect"
import type { ShoppingItemId } from "../../domain/models/shopping-item"
import { ShoppingItemNotFound } from "../../domain/models/shopping-item-errors"
import { ShoppingItemRepository } from "../../domain/repositories/shopping-item-repository"

export const lockShoppingItem = (id: ShoppingItemId) =>
	Effect.gen(function* () {
		const items = yield* ShoppingItemRepository
		const found = yield* items.findForUpdate(id)

		if (Option.isNone(found)) {
			return yield* new ShoppingItemNotFound({ id })
		}

		return found.value
	})

export const updatedOrMissing =
	(id: ShoppingItemId) =>
	<A, E, R>(
		self: Effect.Effect<Option.Option<A>, E, R>,
	): Effect.Effect<A, E | ShoppingItemNotFound, R> =>
		Effect.flatMap(self, (updated) =>
			Option.isSome(updated)
				? Effect.succeed(updated.value)
				: Effect.fail(new ShoppingItemNotFound({ id })),
		)
