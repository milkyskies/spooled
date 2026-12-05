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
import { Slug } from "../../domain/models/values"
import type { DesignRepository } from "../../domain/repositories/design-repository"
import {
	ShoppingItemRepository,
	type ShoppingItemWriteError,
} from "../../domain/repositories/shopping-item-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { CurrentActor } from "../../domain/services/current-actor"
import { IdGenerator } from "../../domain/services/id-generator"
import { addCounts, mergeReasons } from "../../domain/services/shopping-merge"
import { designIdOf } from "./shopping-design"

export const AddShoppingItemInput = Schema.Struct({
	name: ShoppingItemName,
	count: Schema.optionalKey(
		ShoppingCount.annotate({ description: "How many to buy. Leave it out for one." }),
	),
	reason: Schema.OptionFromOptionalNullOr(ShoppingReason),
	where: ShoppingWhere,
	link: Schema.OptionFromOptionalNullOr(
		ShoppingLink.annotate({ description: "A product page, such as an Amazon listing." }),
	),
	designSlug: Schema.OptionFromOptionalNullOr(
		Slug.annotate({ description: "The design it is for, a slug from ListDesigns." }),
	),
})
export type AddShoppingItemInput = typeof AddShoppingItemInput.Type

const store = (input: AddShoppingItemInput) =>
	Effect.gen(function* () {
		const items = yield* ShoppingItemRepository
		const actor = yield* CurrentActor
		const designId = yield* designIdOf(input.designSlug)
		const count = input.count ?? 1
		const needed = yield* items.findNeededForUpdate(input.name)

		if (Option.isSome(needed)) {
			const { item, designId: currentDesignId } = needed.value
			const merged = yield* items.update(item.id, {
				...item,
				count: addCounts(item.count, count),
				reason: mergeReasons(item.reason, input.reason),
				link: Option.orElse(item.link, () => input.link),
				designId: Option.orElse(currentDesignId, () => designId),
			})

			return Option.getOrElse(merged, () => item)
		}

		const ids = yield* IdGenerator
		const id = ShoppingItemId.make(yield* ids.nextId())

		return yield* items.insert({
			id,
			name: input.name,
			count,
			reason: input.reason,
			where: Option.some(input.where),
			link: input.link,
			designId,
			workshopItemId: Option.none(),
			addedBy: actor.name,
			state: "needed",
			settledAt: Option.none(),
			expenseId: Option.none(),
		})
	})

// Two adds of one name at the same moment both miss the needed row, and the second insert hits the unique index. Running it once more finds the first one's row and adds to it.
export const addShoppingItem = (
	input: AddShoppingItemInput,
): Effect.Effect<
	ShoppingItem,
	ShoppingItemWriteError | DesignNotFound,
	ShoppingItemRepository | DesignRepository | Transactor | IdGenerator
> =>
	Effect.gen(function* () {
		const transactor = yield* Transactor

		return yield* transactor
			.run(store(input))
			.pipe(
				Effect.retry({ times: 1, while: (error) => error._tag === "ShoppingItemAlreadyNeeded" }),
			)
	}).pipe(Effect.withSpan("addShoppingItem"))
