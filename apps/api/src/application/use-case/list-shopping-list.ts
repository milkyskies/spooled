import { DateTime, Effect, Schema } from "effect"
import type { ShoppingItem } from "../../domain/models/shopping-item"
import type { DbError } from "../../domain/repositories/db-error"
import { ShoppingItemRepository } from "../../domain/repositories/shopping-item-repository"

export const recentShoppingDays = 14

export const ListShoppingListInput = Schema.Struct({
	show: Schema.optionalKey(
		Schema.Literals(["needed", "recent"]).annotate({
			description: `needed lists what is still to buy, and is the default. recent lists what was bought or dropped in the last ${recentShoppingDays} days, newest first.`,
		}),
	),
	where: Schema.optionalKey(
		Schema.String.annotate({
			description:
				"Only the items whose where contains this text, ignoring capitals, such as 100-yen or amazon.",
		}),
	),
})
export type ListShoppingListInput = typeof ListShoppingListInput.Type

export const listShoppingList = (
	input: ListShoppingListInput,
): Effect.Effect<ReadonlyArray<ShoppingItem>, DbError, ShoppingItemRepository> =>
	Effect.gen(function* () {
		const items = yield* ShoppingItemRepository

		if (input.show === "recent") {
			const now = yield* DateTime.now
			const since = DateTime.toDateUtc(DateTime.subtract(now, { days: recentShoppingDays }))

			return yield* items.findAll({ show: "recent", since, where: input.where })
		}

		return yield* items.findAll({ show: "needed", where: input.where })
	}).pipe(Effect.withSpan("listShoppingList"))
