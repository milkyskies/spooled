import { describe, expect, layer } from "@effect/vitest"
import { asc, sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Duration, Effect, Option } from "effect"
import { TestClock } from "effect/testing"
import { AddShoppingItemInput, addShoppingItem } from "../../application/use-case/add-shopping-item"
import { CreateDesignInput, createDesign } from "../../application/use-case/create-design"
import {
	CreateWorkshopItemInput,
	createWorkshopItem,
} from "../../application/use-case/create-workshop-item"
import { dropShoppingItem } from "../../application/use-case/drop-shopping-item"
import { listShoppingList } from "../../application/use-case/list-shopping-list"
import { listWorkshopItems } from "../../application/use-case/list-workshop-items"
import {
	MarkShoppingItemBoughtInput,
	markShoppingItemBought,
} from "../../application/use-case/mark-shopping-item-bought"
import {
	UpdateShoppingItemInput,
	updateShoppingItem,
} from "../../application/use-case/update-shopping-item"
import {
	UpdateWorkshopItemInput,
	updateWorkshopItem,
} from "../../application/use-case/update-workshop-item"
import { ShoppingItemSettled } from "../../domain/models/shopping-item-errors"
import { CurrentActor } from "../../domain/services/current-actor"
import { expenseTable } from "./schema"
import { decoded, emptyDatabase, TestLive, testDatabaseUrl } from "./test-database"

const add = decoded(AddShoppingItemInput, addShoppingItem)
const markBought = decoded(MarkShoppingItemBoughtInput, markShoppingItemBought)
const update = decoded(UpdateShoppingItemInput, updateShoppingItem)
const addDesign = decoded(CreateDesignInput, createDesign)
const addSupply = decoded(CreateWorkshopItemInput, createWorkshopItem)
const changeSupply = decoded(UpdateWorkshopItemInput, updateWorkshopItem)

const supplyLevel = (id: string) =>
	listWorkshopItems({}).pipe(Effect.map((items) => items.find((item) => item.id === id)?.level))

const asKey = (name: string) => Effect.provideService(CurrentActor, { name })

const fresh = Effect.gen(function* () {
	const db = yield* makeWithDefaults()

	yield* emptyDatabase
	yield* db.execute(sql`truncate shopping_item, expense cascade`)
})

const expenseRows = Effect.gen(function* () {
	const db = yield* makeWithDefaults()

	return yield* db
		.select({
			description: expenseTable.description,
			vendor: expenseTable.vendor,
			amountYen: expenseTable.amountYen,
		})
		.from(expenseTable)
		.orderBy(asc(expenseTable.createdAt))
})

describe.skipIf(Option.isNone(testDatabaseUrl))("shopping list", () => {
	layer(TestLive, { concurrent: false })((it) => {
		it.effect("adds to the needed item of the same name instead of a second row", () =>
			Effect.gen(function* () {
				yield* fresh
				yield* addDesign({ slug: "shrimp-hotel", name: "Shrimp hotel" })

				const first = yield* add({
					name: "Cable ties",
					count: 2,
					reason: "for the cable run",
					where: "100-yen shop",
				}).pipe(asKey("moss"))
				const second = yield* add({
					name: " cable TIES ",
					count: 3,
					reason: "for the shrimp hotel crates",
					where: "Amazon",
					designSlug: "shrimp-hotel",
				}).pipe(asKey("muse"))

				expect(second.id).toBe(first.id)
				expect(second.count).toBe(5)
				expect(second.reason).toEqual(Option.some("for the cable run; for the shrimp hotel crates"))
				expect(second.where).toEqual(Option.some("100-yen shop"))
				expect(second.addedBy).toBe("moss")
				expect(second.designSlug).toEqual(Option.some("shrimp-hotel"))

				const needed = yield* listShoppingList({})

				expect(needed.map((item) => item.name)).toEqual(["Cable ties"])
			}),
		)

		it.effect("filters by where, ignoring capitals", () =>
			Effect.gen(function* () {
				yield* fresh
				yield* add({ name: "Sponges", where: "100-yen shop" })
				yield* add({ name: "PTFE tube", where: "Amazon" })

				const shop = yield* listShoppingList({ where: "100-YEN" })

				expect(shop.map((item) => item.name)).toEqual(["Sponges"])
			}),
		)

		it.effect("records an expense when bought with a price, and deletes it on undo", () =>
			Effect.gen(function* () {
				yield* fresh
				const item = yield* add({ name: "Sponges", count: 3, where: "100-yen shop" })

				const bought = yield* markBought({ id: item.id, priceYen: 330 })

				expect(bought.state).toBe("bought")
				expect(Option.isSome(bought.expenseId)).toBe(true)
				expect(yield* expenseRows).toEqual([
					{ description: "Sponges ×3", vendor: "100-yen shop", amountYen: 330 },
				])

				const back = yield* update({ id: item.id, state: "needed" })

				expect(back.state).toBe("needed")
				expect(back.settledAt).toEqual(Option.none())
				expect(yield* expenseRows).toEqual([])
			}),
		)

		it.effect("asks for nothing on bought, and a second tap changes nothing", () =>
			Effect.gen(function* () {
				yield* fresh
				const item = yield* add({ name: "Sponges", where: "100-yen shop" })

				yield* markBought({ id: item.id })
				const again = yield* markBought({ id: item.id })

				expect(again.state).toBe("bought")
				expect(again.expenseId).toEqual(Option.none())
				expect(yield* expenseRows).toEqual([])
			}),
		)

		it.effect("lists bought and dropped items as recent for 14 days", () =>
			Effect.gen(function* () {
				yield* fresh
				const old = yield* add({ name: "Old glue", where: "Hardware store" })
				const sponges = yield* add({ name: "Sponges", where: "100-yen shop" })
				const tape = yield* add({ name: "Tape", where: "100-yen shop" })

				yield* markBought({ id: old.id })
				yield* TestClock.adjust(Duration.days(15))
				yield* markBought({ id: sponges.id })
				yield* TestClock.adjust(Duration.minutes(1))
				yield* dropShoppingItem({ id: tape.id })

				const recent = yield* listShoppingList({ show: "recent" })

				expect(recent.map((item) => [item.name, item.state])).toEqual([
					["Tape", "dropped"],
					["Sponges", "bought"],
				])
				expect(yield* listShoppingList({})).toEqual([])
			}),
		)

		it.effect("refuses to drop a bought item, and a bought item can be added again", () =>
			Effect.gen(function* () {
				yield* fresh
				const item = yield* add({ name: "Sponges", where: "100-yen shop" })

				yield* markBought({ id: item.id })
				const dropped = yield* Effect.flip(dropShoppingItem({ id: item.id }))

				expect(dropped).toEqual(new ShoppingItemSettled({ name: "Sponges", state: "bought" }))

				const again = yield* add({ name: "Sponges", where: "100-yen shop" })

				expect(again.id).not.toBe(item.id)
				expect(again.state).toBe("needed")
			}),
		)

		it.effect("puts a supply that goes low on the list, and follows its level", () =>
			Effect.gen(function* () {
				yield* fresh
				const glue = yield* addSupply({
					kind: "supply",
					name: "Glue stick",
					note: "100-yen shop\nthe purple one",
				})

				yield* changeSupply({ id: glue.id, level: "low" }).pipe(asKey("owner-app"))
				const [low] = yield* listShoppingList({})

				expect(low?.name).toBe("Glue stick")
				expect(low?.reason).toEqual(Option.some("Low"))
				expect(low?.where).toEqual(Option.some("100-yen shop"))
				expect(low?.addedBy).toBe("owner-app")
				expect(low?.workshopItemId).toEqual(Option.some(glue.id))

				yield* changeSupply({ id: glue.id, level: "out" })
				const [out] = yield* listShoppingList({})

				expect(out?.id).toBe(low?.id)
				expect(out?.reason).toEqual(Option.some("Out"))

				yield* changeSupply({ id: glue.id, level: "have" })

				expect(yield* listShoppingList({})).toEqual([])
				expect((yield* listShoppingList({ show: "recent" })).map((item) => item.state)).toEqual([
					"dropped",
				])
			}),
		)

		it.effect(
			"sets the supply to have when its item is bought, and back to low when put back",
			() =>
				Effect.gen(function* () {
					yield* fresh
					const tape = yield* addSupply({ kind: "supply", name: "Masking tape", level: "low" })
					const [item] = yield* listShoppingList({})

					expect(item?.where).toEqual(Option.none())

					if (item === undefined) return

					yield* markBought({ id: item.id })

					expect(yield* supplyLevel(tape.id)).toEqual(Option.some("have"))
					expect((yield* listShoppingList({ show: "recent" }))[0]?.state).toBe("bought")

					yield* update({ id: item.id, state: "needed" })

					expect(yield* supplyLevel(tape.id)).toEqual(Option.some("low"))
					expect((yield* listShoppingList({})).map(({ id }) => id)).toEqual([item.id])
				}),
		)

		it.effect("puts an out supply back to out when its bought item is put back", () =>
			Effect.gen(function* () {
				yield* fresh
				const tape = yield* addSupply({ kind: "supply", name: "Masking tape", level: "low" })

				yield* changeSupply({ id: tape.id, level: "out" })
				const [item] = yield* listShoppingList({})

				if (item === undefined) return

				yield* markBought({ id: item.id })

				expect(yield* supplyLevel(tape.id)).toEqual(Option.some("have"))

				yield* update({ id: item.id, state: "needed" })

				expect(yield* supplyLevel(tape.id)).toEqual(Option.some("out"))
			}),
		)

		it.effect("links a supply to an item already needed under its name", () =>
			Effect.gen(function* () {
				yield* fresh
				const asked = yield* add({ name: "glue stick", reason: "for labels", where: "Daiso" })
				const glue = yield* addSupply({ kind: "supply", name: "Glue stick" })

				yield* changeSupply({ id: glue.id, level: "low" })
				const needed = yield* listShoppingList({})

				expect(needed.map((item) => [item.id, item.reason, item.workshopItemId])).toEqual([
					[asked.id, Option.some("Low; for labels"), Option.some(glue.id)],
				])
			}),
		)
	})
})
