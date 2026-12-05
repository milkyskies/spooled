import { Context, type Effect, type Option } from "effect"
import type { DesignId } from "../models/design"
import type { ShoppingItem, ShoppingItemId } from "../models/shopping-item"
import type { ShoppingItemAlreadyNeeded } from "../models/shopping-item-errors"
import type { WorkshopItemId, WorkshopItemLevel } from "../models/workshop-item"
import type { DbError } from "./db-error"

export type ShoppingItemValues = Pick<
	ShoppingItem,
	| "name"
	| "count"
	| "reason"
	| "where"
	| "link"
	| "workshopItemId"
	| "state"
	| "settledAt"
	| "expenseId"
> & { readonly designId: Option.Option<DesignId> }

export type NewShoppingItem = ShoppingItemValues & Pick<ShoppingItem, "id" | "addedBy">

export type ShoppingListFilter =
	| { readonly show: "needed"; readonly where?: string | undefined }
	| { readonly show: "recent"; readonly since: Date; readonly where?: string | undefined }

export type ShoppingItemWriteError = DbError | ShoppingItemAlreadyNeeded

// The design a row points at, kept beside the item because the item itself carries only the design's slug and name.
export type LockedShoppingItem = {
	readonly item: ShoppingItem
	readonly designId: Option.Option<DesignId>
	// The level the item's supply had before buying the item set it to have, so putting the item back can restore it.
	readonly supplyLevelBefore: Option.Option<WorkshopItemLevel>
}

export class ShoppingItemRepository extends Context.Service<
	ShoppingItemRepository,
	{
		// Needed items in where order, then oldest first. Recent items newest first.
		readonly findAll: (
			filter: ShoppingListFilter,
		) => Effect.Effect<ReadonlyArray<ShoppingItem>, DbError>
		readonly findById: (id: ShoppingItemId) => Effect.Effect<Option.Option<ShoppingItem>, DbError>
		// Locks the row, so run it in a transaction.
		readonly findForUpdate: (
			id: ShoppingItemId,
		) => Effect.Effect<Option.Option<LockedShoppingItem>, DbError>
		// The needed item with this name, ignoring case and surrounding spaces. Locks the row, so run it in a transaction.
		readonly findNeededForUpdate: (
			name: string,
		) => Effect.Effect<Option.Option<LockedShoppingItem>, DbError>
		// The needed item a supply put on the list. Locks the row, so run it in a transaction.
		readonly findNeededForSupplyUpdate: (
			id: WorkshopItemId,
		) => Effect.Effect<Option.Option<LockedShoppingItem>, DbError>
		readonly insert: (item: NewShoppingItem) => Effect.Effect<ShoppingItem, ShoppingItemWriteError>
		readonly setSupplyLevelBefore: (
			id: ShoppingItemId,
			level: Option.Option<WorkshopItemLevel>,
		) => Effect.Effect<void, DbError>
		// None means no item has the id.
		readonly update: (
			id: ShoppingItemId,
			values: ShoppingItemValues,
		) => Effect.Effect<Option.Option<ShoppingItem>, ShoppingItemWriteError>
	}
>()("ShoppingItemRepository") {}
