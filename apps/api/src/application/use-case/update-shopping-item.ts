import { Effect, Option, Schema } from "effect"
import type { DesignNotFound } from "../../domain/models/design-not-found"
import {
	ShoppingCount,
	type ShoppingItem,
	ShoppingItemId,
	ShoppingItemName,
	ShoppingLink,
	ShoppingReason,
	ShoppingWhere,
} from "../../domain/models/shopping-item"
import type { ShoppingItemNotFound } from "../../domain/models/shopping-item-errors"
import { Slug } from "../../domain/models/values"
import type { WorkshopItemLevel } from "../../domain/models/workshop-item"
import type { DesignRepository } from "../../domain/repositories/design-repository"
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
import { setSupplyLevel } from "./follow-supply-level"
import { designIdOf } from "./shopping-design"
import { lockShoppingItem, updatedOrMissing } from "./shopping-lock"

export const UpdateShoppingItemChanges = Schema.Struct({
	name: Schema.optionalKey(ShoppingItemName),
	count: Schema.optionalKey(ShoppingCount.annotate({ description: "How many to buy." })),
	reason: Schema.optionalKey(
		Schema.OptionFromNullOr(
			ShoppingReason.annotate({
				description: "Why it is needed. Omit to keep the current reason. Pass null to clear it.",
			}),
		),
	),
	where: Schema.optionalKey(ShoppingWhere),
	link: Schema.optionalKey(
		Schema.OptionFromNullOr(
			ShoppingLink.annotate({
				description: "A product page. Omit to keep the current link. Pass null to clear it.",
			}),
		),
	),
	designSlug: Schema.optionalKey(
		Schema.OptionFromNullOr(
			Slug.annotate({
				description:
					"The design it is for, a slug from ListDesigns. Omit to keep the current design. Pass null to clear it.",
			}),
		),
	),
	state: Schema.optionalKey(
		Schema.Literal("needed").annotate({
			description:
				"Pass needed to put a bought or dropped item back on the list, such as to undo a tap. An expense recorded when it was bought is deleted with it, and a supply it was bought for goes back to the level it had before. Use MarkBought and DropShoppingItem for the other states.",
		}),
	),
})

export const UpdateShoppingItemInput = Schema.Struct({
	id: ShoppingItemId.annotate({ description: "The id of the item, from ListShoppingList." }),
	...UpdateShoppingItemChanges.fields,
})
export type UpdateShoppingItemInput = typeof UpdateShoppingItemInput.Type

const storeChanges = (input: UpdateShoppingItemInput) =>
	Effect.gen(function* () {
		const items = yield* ShoppingItemRepository
		const { item, designId, supplyLevelBefore } = yield* lockShoppingItem(input.id)
		const putBack = input.state === "needed" && item.state !== "needed"

		if (putBack && Option.isSome(item.expenseId)) {
			const expenses = yield* ExpenseRepository

			yield* expenses.remove(item.expenseId.value)
		}

		const newDesignId =
			input.designSlug === undefined ? designId : yield* designIdOf(input.designSlug)

		if (putBack) {
			const restored = Option.getOrElse(supplyLevelBefore, (): WorkshopItemLevel => "low")

			yield* setSupplyLevel(item.workshopItemId, restored, (level) => level === "have")
			yield* items.setSupplyLevelBefore(item.id, Option.none())
		}

		return yield* items
			.update(input.id, {
				name: input.name ?? item.name,
				count: input.count ?? item.count,
				reason: input.reason ?? item.reason,
				where: input.where === undefined ? item.where : Option.some(input.where),
				link: input.link ?? item.link,
				designId: newDesignId,
				workshopItemId: item.workshopItemId,
				state: putBack ? "needed" : item.state,
				settledAt: putBack ? Option.none() : item.settledAt,
				expenseId: putBack ? Option.none() : item.expenseId,
			})
			.pipe(updatedOrMissing(input.id))
	})

export const updateShoppingItem = (
	input: UpdateShoppingItemInput,
): Effect.Effect<
	ShoppingItem,
	ShoppingItemWriteError | WorkshopItemWriteError | ShoppingItemNotFound | DesignNotFound,
	| ShoppingItemRepository
	| DesignRepository
	| ExpenseRepository
	| WorkshopItemRepository
	| Transactor
> =>
	Effect.gen(function* () {
		const transactor = yield* Transactor

		return yield* transactor.run(storeChanges(input))
	}).pipe(Effect.withSpan("updateShoppingItem", { attributes: { "shopping_item.id": input.id } }))
