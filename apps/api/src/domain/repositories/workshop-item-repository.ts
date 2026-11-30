import { Context, type Effect, type Option } from "effect"
import type { DuplicateWorkshopItemName } from "../models/duplicate-workshop-item-name"
import type { ExpenseNotFound } from "../models/expense-not-found"
import type {
	WorkshopItem,
	WorkshopItemId,
	WorkshopItemKind,
	WorkshopItemLevel,
} from "../models/workshop-item"
import type { DbError } from "./db-error"

export type WorkshopItemValues = Pick<
	WorkshopItem,
	"kind" | "name" | "place" | "note" | "level" | "expenseId"
>

export type NewWorkshopItem = WorkshopItemValues & Pick<WorkshopItem, "id">

export type WorkshopItemFilter = {
	readonly kind?: WorkshopItemKind
	readonly level?: WorkshopItemLevel
}

export type WorkshopItemWriteError = DbError | DuplicateWorkshopItemName | ExpenseNotFound

export class WorkshopItemRepository extends Context.Service<
	WorkshopItemRepository,
	{
		// In name order.
		readonly findAll: (
			filter: WorkshopItemFilter,
		) => Effect.Effect<ReadonlyArray<WorkshopItem>, DbError>
		// Locks the row, so run it in a transaction.
		readonly findForUpdate: (
			id: WorkshopItemId,
		) => Effect.Effect<Option.Option<WorkshopItem>, DbError>
		readonly insert: (item: NewWorkshopItem) => Effect.Effect<WorkshopItem, WorkshopItemWriteError>
		// None means no item has the id.
		readonly update: (
			id: WorkshopItemId,
			values: WorkshopItemValues,
		) => Effect.Effect<Option.Option<WorkshopItem>, WorkshopItemWriteError>
		// Returns the removed item. None means no item has the id.
		readonly remove: (id: WorkshopItemId) => Effect.Effect<Option.Option<WorkshopItem>, DbError>
	}
>()("WorkshopItemRepository") {}
