import { Effect, Schema } from "effect"
import { Tool, Toolkit } from "effect/ai"
import {
	CreateWorkshopItemInput,
	createWorkshopItem,
} from "../../application/use-case/create-workshop-item"
import {
	DeleteWorkshopItemInput,
	deleteWorkshopItem,
} from "../../application/use-case/delete-workshop-item"
import {
	ListWorkshopItemsInput,
	listWorkshopItems,
} from "../../application/use-case/list-workshop-items"
import {
	UpdateWorkshopItemInput,
	updateWorkshopItem,
} from "../../application/use-case/update-workshop-item"
import { DuplicateWorkshopItemName } from "../../domain/models/duplicate-workshop-item-name"
import { ExpenseNotFound } from "../../domain/models/expense-not-found"
import { LevelRequiresSupply } from "../../domain/models/level-requires-supply"
import { WorkshopItem } from "../../domain/models/workshop-item"
import { WorkshopItemNotFound } from "../../domain/models/workshop-item-not-found"
import type { Transactor } from "../../domain/repositories/transactor"
import type { WorkshopItemRepository } from "../../domain/repositories/workshop-item-repository"
import type { IdGenerator } from "../../domain/services/id-generator"

const ListWorkshopItemsTool = Tool.make("ListWorkshopItems", {
	description:
		"Read what the workshop has, in name order, to answer a question such as do I have M3 screws or what should I buy. kind is equipment (a machine, such as the printer), tool (a hand tool that lasts, such as calipers) or supply (used up and bought again, such as screws, glue or tape). Only a supply has a level: have means enough, low means buy more soon, out means none left. An item missing from the list is not recorded. Filter by kind or level. Filament is in ListSpools and packaging in ListPackagingItems.",
	parameters: ListWorkshopItemsInput,
	success: Schema.Struct({ items: Schema.Array(WorkshopItem) }),
}).annotate(Tool.Readonly, true)

const CreateWorkshopItemTool = Tool.make("CreateWorkshopItem", {
	description:
		"Record one thing the workshop has: equipment (a machine), a tool (a hand tool that lasts) or a supply (used up and bought again). A supply starts at level have (enough) unless you pass low (buy more soon) or out (none left). Equipment and tools take no level. The list carries no money, so record what was paid with RecordExpense and pass its id as expenseId. A name that is already listed is refused, so check ListWorkshopItems first.",
	parameters: CreateWorkshopItemInput,
	success: WorkshopItem,
	failure: Schema.Union([DuplicateWorkshopItemName, LevelRequiresSupply, ExpenseNotFound]),
})

const UpdateWorkshopItemTool = Tool.make("UpdateWorkshopItem", {
	description:
		"Record a change to one workshop item, found by its id from ListWorkshopItems: its kind (equipment, tool or supply), name, place, note, level or receipt. Only the fields you pass change. When the user is low on a supply, set level to low. When it has run out, set out. When it has been bought, set have. Equipment and tools have no level.",
	parameters: UpdateWorkshopItemInput,
	success: WorkshopItem,
	failure: Schema.Union([
		WorkshopItemNotFound,
		DuplicateWorkshopItemName,
		LevelRequiresSupply,
		ExpenseNotFound,
	]),
})

const DeleteWorkshopItemTool = Tool.make("DeleteWorkshopItem", {
	description:
		"Remove one workshop item (equipment, tool or supply), found by its id from ListWorkshopItems, for good: a thing that was thrown away, sold or listed by mistake. Returns the removed item. Its receipt stays. A supply that has run out and will be bought again stays listed: set its level to out with UpdateWorkshopItem.",
	parameters: DeleteWorkshopItemInput,
	success: WorkshopItem,
	failure: WorkshopItemNotFound,
})

export const WorkshopItemsToolkit = Toolkit.make(
	ListWorkshopItemsTool,
	CreateWorkshopItemTool,
	UpdateWorkshopItemTool,
	DeleteWorkshopItemTool,
)

export const WorkshopItemsToolHandlersLive = WorkshopItemsToolkit.toLayer(
	Effect.gen(function* () {
		const services = yield* Effect.context<WorkshopItemRepository | Transactor | IdGenerator>()

		return {
			ListWorkshopItems: (input) =>
				listWorkshopItems(input).pipe(
					Effect.map((items) => ({ items })),
					Effect.provide(services),
					Effect.orDie,
				),
			CreateWorkshopItem: (input) =>
				createWorkshopItem(input).pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
			UpdateWorkshopItem: (input) =>
				updateWorkshopItem(input).pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
			DeleteWorkshopItem: (input) =>
				deleteWorkshopItem(input).pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
		}
	}),
)
