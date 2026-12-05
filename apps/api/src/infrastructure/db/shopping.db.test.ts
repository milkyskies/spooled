import { describe, expect, layer } from "@effect/vitest"
import { asc, sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Duration, Effect, Option } from "effect"
import { TestClock } from "effect/testing"
import { AddShoppingItemInput, addShoppingItem } from "../../application/use-case/add-shopping-item"
import { CreateDesignInput, createDesign } from "../../application/use-case/create-design"
import { dropShoppingItem } from "../../application/use-case/drop-shopping-item"
import { listShoppingList } from "../../application/use-case/list-shopping-list"
import {
	MarkShoppingItemBoughtInput,
	markShoppingItemBought,
} from "../../application/use-case/mark-shopping-item-bought"
import {
	UpdateShoppingItemInput,
	updateShoppingItem,
} from "../../application/use-case/update-shopping-item"
import { ShoppingItemSettled } from "../../domain/models/shopping-item-errors"
import { CurrentActor } from "../../domain/services/current-actor"
import { expenseTable } from "./schema"
import { decoded, emptyDatabase, TestLive, testDatabaseUrl } from "./test-database"

const add = decoded(AddShoppingItemInput, addShoppingItem)
const markBought = decoded(MarkShoppingItemBoughtInput, markShoppingItemBought)
const update = decoded(UpdateShoppingItemInput, updateShoppingItem)
const addDesign = decoded(CreateDesignInput, createDesign)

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
				expect(second.where).toBe("100-yen shop")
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
	})
})
