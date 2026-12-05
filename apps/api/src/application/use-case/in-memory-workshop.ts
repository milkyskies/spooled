import { Effect, Layer, Option } from "effect"
import { DuplicateWorkshopItemName } from "../../domain/models/duplicate-workshop-item-name"
import { ShoppingItem } from "../../domain/models/shopping-item"
import { WorkshopItem } from "../../domain/models/workshop-item"
import { ShoppingItemRepository } from "../../domain/repositories/shopping-item-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { WorkshopItemRepository } from "../../domain/repositories/workshop-item-repository"
import { IdGenerator } from "../../domain/services/id-generator"

export const newItemId = "01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b90"

// Refuses a taken name the way the database's unique index does.
// The shopping list only takes the items a supply adds, which the test reads from the array it passes.
export const makeWorkshopLive = (
	stored: ReadonlyArray<WorkshopItem>,
	shopping: Array<ShoppingItem> = [],
) => {
	const rows = new Map(stored.map((item) => [item.id, item]))

	const store = (item: WorkshopItem) =>
		Effect.suspend(() => {
			const taken = [...rows.values()].some(
				(other) => other.id !== item.id && other.name.toLowerCase() === item.name.toLowerCase(),
			)

			if (taken) return Effect.fail(new DuplicateWorkshopItemName({ name: item.name }))

			rows.set(item.id, item)

			return Effect.succeed(item)
		})

	return Layer.mergeAll(
		Layer.succeed(WorkshopItemRepository, {
			findAll: () => Effect.sync(() => [...rows.values()]),
			findForUpdate: (id) => Effect.sync(() => Option.fromUndefinedOr(rows.get(id))),
			insert: (item) =>
				store(new WorkshopItem({ ...item, createdAt: new Date(0), updatedAt: new Date(0) })),
			update: (id, values) =>
				Option.fromUndefinedOr(rows.get(id)).pipe(
					Option.map((item) => store(new WorkshopItem({ ...item, ...values }))),
					Effect.transposeOption,
				),
			remove: (id) =>
				Effect.sync(() => {
					const removed = Option.fromUndefinedOr(rows.get(id))

					rows.delete(id)

					return removed
				}),
		}),
		Layer.succeed(ShoppingItemRepository, {
			findAll: () => Effect.succeed([]),
			findById: () => Effect.succeedNone,
			findForUpdate: () => Effect.succeedNone,
			findNeededForUpdate: () => Effect.succeedNone,
			findNeededForSupplyUpdate: () => Effect.succeedNone,
			insert: (item) =>
				Effect.sync(() => {
					const added = new ShoppingItem({
						...item,
						designSlug: Option.none(),
						designName: Option.none(),
						createdAt: new Date(0),
						updatedAt: new Date(0),
					})

					shopping.push(added)

					return added
				}),
			setSupplyLevelBefore: () => Effect.void,
			update: () => Effect.succeedNone,
		}),
		Layer.succeed(Transactor, { run: (effect) => effect }),
		Layer.succeed(IdGenerator, { nextId: () => Effect.succeed(newItemId) }),
	)
}
