import { Effect, Schema } from "effect"
import { Tool, Toolkit } from "effect/ai"
import { AddShoppingItemInput, addShoppingItem } from "../../application/use-case/add-shopping-item"
import {
	DropShoppingItemInput,
	dropShoppingItem,
} from "../../application/use-case/drop-shopping-item"
import {
	ListShoppingListInput,
	listShoppingList,
} from "../../application/use-case/list-shopping-list"
import {
	MarkShoppingItemBoughtInput,
	markShoppingItemBought,
} from "../../application/use-case/mark-shopping-item-bought"
import {
	UpdateShoppingItemInput,
	updateShoppingItem,
} from "../../application/use-case/update-shopping-item"
import { Failure } from "../../domain/models/failure"
import { ShoppingItem } from "../../domain/models/shopping-item"
import type { DesignRepository } from "../../domain/repositories/design-repository"
import type { ExpenseRepository } from "../../domain/repositories/expense-repository"
import type { ShoppingItemRepository } from "../../domain/repositories/shopping-item-repository"
import type { Transactor } from "../../domain/repositories/transactor"
import type { WorkshopItemRepository } from "../../domain/repositories/workshop-item-repository"
import type { IdGenerator } from "../../domain/services/id-generator"
import { answerTool } from "./tool-failure"

const ListShoppingListTool = Tool.make("ListShoppingList", {
	description:
		"Read the owner's shopping list: what to buy, how many, why, where to buy it and for which design. By default it lists what is still needed, grouped by where. Pass show recent for what was bought or dropped in the last 14 days. Pass where to see one shop's items, such as 100-yen.",
	parameters: ListShoppingListInput,
	success: Schema.Struct({ items: Schema.Array(ShoppingItem) }),
	failure: Failure,
}).annotate(Tool.Readonly, true)

const AddShoppingItemTool = Tool.make("AddShoppingItem", {
	description:
		"Put something on the owner's shopping list for them to buy. Give what, how many, one line on why, and where to buy it in plain words, such as 100-yen shop, Amazon or hardware store; reuse a where already on the list so items group together. A link to a product page and the design it is for are optional. When the same name is already needed, ignoring capitals, the count and the reason are added to that item instead of a second one.",
	parameters: AddShoppingItemInput,
	success: ShoppingItem,
	failure: Failure,
})

const UpdateShoppingItemTool = Tool.make("UpdateShoppingItem", {
	description:
		"Change one shopping item, found by its id from ListShoppingList: its name, count, reason, where, link or design. Only the fields you pass change. Pass state needed to put a bought or dropped item back on the list.",
	parameters: UpdateShoppingItemInput,
	success: ShoppingItem,
	failure: Failure,
})

const MarkBoughtTool = Tool.make("MarkBought", {
	description:
		"Record that the owner bought a shopping item, found by its id from ListShoppingList. Nothing more is needed. When the owner says what it cost, pass priceYen and an expense is recorded the same way RecordExpense would, with the where as the vendor. Marking an item that is already bought changes nothing.",
	parameters: MarkShoppingItemBoughtInput,
	success: ShoppingItem,
	failure: Failure,
})

const DropShoppingItemTool = Tool.make("DropShoppingItem", {
	description:
		"Take an item off the shopping list without buying it, found by its id from ListShoppingList, such as when it is no longer needed or was added by mistake. It stays in the recent list for 14 days and UpdateShoppingItem with state needed puts it back.",
	parameters: DropShoppingItemInput,
	success: ShoppingItem,
	failure: Failure,
})

export const ShoppingToolkit = Toolkit.make(
	ListShoppingListTool,
	AddShoppingItemTool,
	UpdateShoppingItemTool,
	MarkBoughtTool,
	DropShoppingItemTool,
)

export const ShoppingToolHandlersLive = ShoppingToolkit.toLayer(
	Effect.gen(function* () {
		const services = yield* Effect.context<
			| ShoppingItemRepository
			| DesignRepository
			| ExpenseRepository
			| WorkshopItemRepository
			| Transactor
			| IdGenerator
		>()

		return {
			ListShoppingList: (input) =>
				listShoppingList(input).pipe(
					Effect.map((items) => ({ items })),
					answerTool(services),
				),
			AddShoppingItem: (input) => addShoppingItem(input).pipe(answerTool(services)),
			UpdateShoppingItem: (input) => updateShoppingItem(input).pipe(answerTool(services)),
			MarkBought: (input) => markShoppingItemBought(input).pipe(answerTool(services)),
			DropShoppingItem: (input) => dropShoppingItem(input).pipe(answerTool(services)),
		}
	}),
)
