import { DateTime, Effect, Option, Schema } from "effect"
import { ExpenseCategory, ExpenseId } from "../../domain/models/expense"
import { type ShoppingItem, ShoppingItemId } from "../../domain/models/shopping-item"
import {
	type ShoppingItemNotFound,
	ShoppingItemSettled,
} from "../../domain/models/shopping-item-errors"
import { CalendarDate, Yen } from "../../domain/models/values"
import { ExpenseRepository } from "../../domain/repositories/expense-repository"
import {
	ShoppingItemRepository,
	type ShoppingItemWriteError,
} from "../../domain/repositories/shopping-item-repository"
import { Transactor } from "../../domain/repositories/transactor"
import type {
	WorkshopItemRepository,
	WorkshopItemWriteError,
} from "../../domain/repositories/workshop-item-repository"
import { IdGenerator } from "../../domain/services/id-generator"
import { japanDate } from "../../domain/services/japan-date"
import { setSupplyLevel } from "./follow-supply-level"
import { lockShoppingItem, updatedOrMissing } from "./shopping-lock"

export const MarkShoppingItemBoughtChanges = Schema.Struct({
	priceYen: Schema.optionalKey(
		Yen.annotate({
			description:
				"What was paid for all of them, in yen. When given, an expense is recorded as RecordExpense would, so the money pages count it. Leave it out when the price is on a receipt recorded another way.",
		}),
	),
	category: Schema.optionalKey(
		ExpenseCategory.annotate({
			description: "The expense category, used only with priceYen. Leave it out for supplies.",
		}),
	),
	spentOn: Schema.optionalKey(
		CalendarDate.annotate({
			description:
				"The day it was bought, as YYYY-MM-DD in Japan, used only with priceYen. Leave it out for today.",
		}),
	),
})

export const MarkShoppingItemBoughtInput = Schema.Struct({
	id: ShoppingItemId.annotate({ description: "The id of the item, from ListShoppingList." }),
	...MarkShoppingItemBoughtChanges.fields,
})
export type MarkShoppingItemBoughtInput = typeof MarkShoppingItemBoughtInput.Type

const expenseDescription = (item: ShoppingItem) =>
	item.count === 1 ? item.name : `${item.name} ×${item.count}`

const store = (input: MarkShoppingItemBoughtInput) =>
	Effect.gen(function* () {
		const items = yield* ShoppingItemRepository
		const { item, designId } = yield* lockShoppingItem(input.id)

		// A second tap on the phone sends the same mark again, and it changes nothing.
		if (item.state === "bought" && input.priceYen === undefined) return item

		if (item.state !== "needed") {
			return yield* new ShoppingItemSettled({ name: item.name, state: item.state })
		}

		const now = DateTime.toDateUtc(yield* DateTime.now)
		const expenseId =
			input.priceYen === undefined
				? Option.none<ExpenseId>()
				: Option.some(
						yield* recordPrice(item, input.priceYen, {
							category: input.category ?? "supplies",
							spentOn: input.spentOn ?? japanDate(now),
						}),
					)

		const supplyLevelBefore = yield* setSupplyLevel(
			item.workshopItemId,
			"have",
			(level) => level !== "have",
		)

		yield* items.setSupplyLevelBefore(item.id, supplyLevelBefore)

		return yield* items
			.update(item.id, {
				...item,
				designId,
				state: "bought",
				settledAt: Option.some(now),
				expenseId,
			})
			.pipe(updatedOrMissing(item.id))
	})

const recordPrice = (
	item: ShoppingItem,
	amountYen: Yen,
	on: { readonly category: ExpenseCategory; readonly spentOn: CalendarDate },
) =>
	Effect.gen(function* () {
		const expenses = yield* ExpenseRepository
		const ids = yield* IdGenerator
		const id = ExpenseId.make(yield* ids.nextId())

		const expense = yield* expenses.insert({
			id,
			spentOn: on.spentOn,
			category: on.category,
			description: expenseDescription(item),
			vendor: item.where,
			amountYen,
			depreciationYears: Option.none(),
		})

		return expense.id
	})

export const markShoppingItemBought = (
	input: MarkShoppingItemBoughtInput,
): Effect.Effect<
	ShoppingItem,
	ShoppingItemWriteError | WorkshopItemWriteError | ShoppingItemNotFound | ShoppingItemSettled,
	ShoppingItemRepository | ExpenseRepository | WorkshopItemRepository | Transactor | IdGenerator
> =>
	Effect.gen(function* () {
		const transactor = yield* Transactor

		return yield* transactor.run(store(input))
	}).pipe(
		Effect.withSpan("markShoppingItemBought", { attributes: { "shopping_item.id": input.id } }),
	)
