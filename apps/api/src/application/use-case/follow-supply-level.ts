import { DateTime, Effect, Option } from "effect"
import { ShoppingItemId } from "../../domain/models/shopping-item"
import type { WorkshopItem, WorkshopItemLevel } from "../../domain/models/workshop-item"
import { ShoppingItemRepository } from "../../domain/repositories/shopping-item-repository"
import { WorkshopItemRepository } from "../../domain/repositories/workshop-item-repository"
import { CurrentActor } from "../../domain/services/current-actor"
import { IdGenerator } from "../../domain/services/id-generator"
import { whereFromNote, withLevelReason } from "../../domain/services/shopping-merge"

const levelWords: Record<Exclude<WorkshopItemLevel, "have">, string> = { low: "Low", out: "Out" }

const shoppingLevel = (supply: WorkshopItem) =>
	supply.kind === "supply"
		? Option.filter(supply.level, (level): level is "low" | "out" => level !== "have")
		: Option.none()

const dropFor = (supply: WorkshopItem) =>
	Effect.gen(function* () {
		const items = yield* ShoppingItemRepository
		const linked = yield* items.findNeededForSupplyUpdate(supply.id)

		if (Option.isNone(linked)) return

		const { item, designId } = linked.value
		const now = DateTime.toDateUtc(yield* DateTime.now)

		yield* items.update(item.id, {
			...item,
			designId,
			state: "dropped",
			settledAt: Option.some(now),
		})
	})

const addFor = (supply: WorkshopItem, level: "low" | "out") =>
	Effect.gen(function* () {
		const items = yield* ShoppingItemRepository
		const word = levelWords[level]
		const linked = yield* items.findNeededForSupplyUpdate(supply.id)
		const sameName = Option.isSome(linked) ? linked : yield* items.findNeededForUpdate(supply.name)

		if (Option.isSome(sameName)) {
			const { item, designId } = sameName.value

			yield* items.update(item.id, {
				...item,
				designId,
				reason: withLevelReason(item.reason, word),
				workshopItemId: Option.some(supply.id),
			})

			return
		}

		const actor = yield* CurrentActor
		const ids = yield* IdGenerator
		const id = ShoppingItemId.make(yield* ids.nextId())

		yield* items.insert({
			id,
			name: supply.name,
			count: 1,
			reason: Option.some(word),
			where: whereFromNote(supply.note),
			link: Option.none(),
			designId: Option.none(),
			workshopItemId: Option.some(supply.id),
			addedBy: actor.name,
			state: "needed",
			settledAt: Option.none(),
			expenseId: Option.none(),
		})
	})

// Runs in the transaction that changed the supply, so the supply's level and its shopping item never disagree. Only a change of level acts, so renaming a low supply does not bring back an item the owner dropped from the list.
export const followSupplyLevel = (supply: WorkshopItem, before: Option.Option<WorkshopItemLevel>) =>
	Effect.gen(function* () {
		const now = shoppingLevel(supply)

		if (Option.isNone(now)) {
			yield* dropFor(supply)

			return
		}

		if (Option.contains(before, now.value)) return

		yield* addFor(supply, now.value)
	})

// Buying the item tops the supply back up, and putting it back on the list restores the level it had. Returns the level the supply had when this changed it.
export const setSupplyLevel = (
	supplyId: Option.Option<WorkshopItem["id"]>,
	level: WorkshopItemLevel,
	when: (current: WorkshopItemLevel) => boolean,
) =>
	Effect.gen(function* () {
		if (Option.isNone(supplyId)) return Option.none<WorkshopItemLevel>()

		const supplies = yield* WorkshopItemRepository
		const found = yield* supplies.findForUpdate(supplyId.value)

		if (Option.isNone(found)) return Option.none<WorkshopItemLevel>()

		const supply = found.value

		if (supply.kind !== "supply" || !Option.exists(supply.level, when)) {
			return Option.none<WorkshopItemLevel>()
		}

		yield* supplies.update(supply.id, { ...supply, level: Option.some(level) })

		return supply.level
	})
