import { Effect, Option, Schema } from "effect"
import { ExpenseId } from "../../domain/models/expense"
import type { LevelRequiresSupply } from "../../domain/models/level-requires-supply"
import { Name } from "../../domain/models/values"
import {
	type WorkshopItem,
	WorkshopItemId,
	WorkshopItemKind,
	WorkshopItemLevel,
	WorkshopItemName,
} from "../../domain/models/workshop-item"
import type {
	ShoppingItemRepository,
	ShoppingItemWriteError,
} from "../../domain/repositories/shopping-item-repository"
import { Transactor } from "../../domain/repositories/transactor"
import {
	WorkshopItemRepository,
	type WorkshopItemWriteError,
} from "../../domain/repositories/workshop-item-repository"
import { IdGenerator } from "../../domain/services/id-generator"
import { settleLevel } from "../../domain/services/workshop-item-level"
import { followSupplyLevel } from "./follow-supply-level"

export const CreateWorkshopItemInput = Schema.Struct({
	kind: WorkshopItemKind,
	name: WorkshopItemName,
	place: Schema.OptionFromOptionalNullOr(
		Name.annotate({ description: "Where it is kept, such as drawer 2." }),
	),
	note: Schema.OptionFromOptionalNullOr(
		Schema.String.annotate({
			description: "Anything worth knowing, such as spare, not installed.",
		}),
	),
	level: Schema.OptionFromOptionalNullOr(
		WorkshopItemLevel.annotate({
			description:
				"How much is left: have means enough, low means buy more soon, out means none left. Only for a supply, where leaving it out means have.",
		}),
	),
	expenseId: Schema.OptionFromOptionalNullOr(
		ExpenseId.annotate({
			description:
				"The receipt it was bought on, an id from ListExpenses. Many items can share one.",
		}),
	),
})
export type CreateWorkshopItemInput = typeof CreateWorkshopItemInput.Type

export const createWorkshopItem = (
	input: CreateWorkshopItemInput,
): Effect.Effect<
	WorkshopItem,
	WorkshopItemWriteError | ShoppingItemWriteError | LevelRequiresSupply,
	WorkshopItemRepository | ShoppingItemRepository | Transactor | IdGenerator
> =>
	Effect.gen(function* () {
		const items = yield* WorkshopItemRepository
		const ids = yield* IdGenerator
		const level = yield* Effect.fromResult(
			settleLevel({ kind: input.kind, current: Option.none(), sent: input.level }),
		)
		const id = WorkshopItemId.make(yield* ids.nextId())
		const transactor = yield* Transactor

		return yield* transactor.run(
			Effect.gen(function* () {
				const item = yield* items.insert({ ...input, id, level })

				yield* followSupplyLevel(item, Option.none())

				return item
			}),
		)
	}).pipe(
		Effect.withSpan("createWorkshopItem", { attributes: { "workshop_item.kind": input.kind } }),
	)
