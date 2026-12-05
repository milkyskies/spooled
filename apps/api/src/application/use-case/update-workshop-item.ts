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
import { WorkshopItemNotFound } from "../../domain/models/workshop-item-not-found"
import type {
	ShoppingItemRepository,
	ShoppingItemWriteError,
} from "../../domain/repositories/shopping-item-repository"
import { Transactor } from "../../domain/repositories/transactor"
import {
	WorkshopItemRepository,
	type WorkshopItemWriteError,
} from "../../domain/repositories/workshop-item-repository"
import type { IdGenerator } from "../../domain/services/id-generator"
import { settleLevel } from "../../domain/services/workshop-item-level"
import { followSupplyLevel } from "./follow-supply-level"

export const UpdateWorkshopItemChanges = Schema.Struct({
	kind: Schema.optionalKey(
		WorkshopItemKind.annotate({
			description:
				"equipment is a machine, tool is a hand tool that lasts, supply is used up and bought again. Changing to supply sets the level to have unless you pass one. Changing away from supply clears the level.",
		}),
	),
	name: Schema.optionalKey(WorkshopItemName),
	place: Schema.optionalKey(
		Schema.OptionFromNullOr(
			Name.annotate({
				description: "Where it is kept. Omit to keep the current place. Pass null to clear it.",
			}),
		),
	),
	note: Schema.optionalKey(
		Schema.OptionFromNullOr(
			Schema.String.annotate({
				description: "Omit to keep the current note. Pass null to clear it.",
			}),
		),
	),
	level: Schema.optionalKey(
		WorkshopItemLevel.annotate({
			description:
				"How much of a supply is left: have means enough, low means buy more soon, out means none left. Refused for equipment and tools.",
		}),
	),
	expenseId: Schema.optionalKey(
		Schema.OptionFromNullOr(
			ExpenseId.annotate({
				description:
					"The receipt it was bought on, an id from ListExpenses. Omit to keep the current one. Pass null to clear it.",
			}),
		),
	),
})

export const UpdateWorkshopItemInput = Schema.Struct({
	id: WorkshopItemId.annotate({ description: "The id of the item, from ListWorkshopItems." }),
	...UpdateWorkshopItemChanges.fields,
})
export type UpdateWorkshopItemInput = typeof UpdateWorkshopItemInput.Type

// The level depends on the stored kind, so the row stays locked between reading it and writing the change, and the shopping list follows the new level in the same transaction.
const storeChanges = (input: UpdateWorkshopItemInput) =>
	Effect.gen(function* () {
		const items = yield* WorkshopItemRepository
		const found = yield* items.findForUpdate(input.id)

		if (Option.isNone(found)) {
			return yield* new WorkshopItemNotFound({ id: input.id })
		}

		const current = found.value
		const kind = input.kind ?? current.kind
		const level = yield* Effect.fromResult(
			settleLevel({
				kind,
				current: current.level,
				sent: Option.fromUndefinedOr(input.level),
			}),
		)

		const updated = yield* items.update(input.id, {
			kind,
			name: input.name ?? current.name,
			place: input.place ?? current.place,
			note: input.note ?? current.note,
			level,
			expenseId: input.expenseId ?? current.expenseId,
		})

		if (Option.isNone(updated)) {
			return yield* new WorkshopItemNotFound({ id: input.id })
		}

		yield* followSupplyLevel(updated.value, current.level)

		return updated.value
	})

export const updateWorkshopItem = (
	input: UpdateWorkshopItemInput,
): Effect.Effect<
	WorkshopItem,
	WorkshopItemWriteError | ShoppingItemWriteError | WorkshopItemNotFound | LevelRequiresSupply,
	WorkshopItemRepository | ShoppingItemRepository | Transactor | IdGenerator
> =>
	Effect.gen(function* () {
		const transactor = yield* Transactor

		return yield* transactor.run(storeChanges(input))
	}).pipe(Effect.withSpan("updateWorkshopItem", { attributes: { "workshop_item.id": input.id } }))
