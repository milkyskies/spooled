import { describe, expect, it } from "@effect/vitest"
import { Effect, Option, Schema } from "effect"
import { DuplicateWorkshopItemName } from "../../domain/models/duplicate-workshop-item-name"
import { ExpenseId } from "../../domain/models/expense"
import { LevelRequiresSupply } from "../../domain/models/level-requires-supply"
import { WorkshopItem, WorkshopItemId } from "../../domain/models/workshop-item"
import { WorkshopItemNotFound } from "../../domain/models/workshop-item-not-found"
import { makeWorkshopLive, newItemId } from "./in-memory-workshop"
import { UpdateWorkshopItemInput, updateWorkshopItem } from "./update-workshop-item"

const calipers = new WorkshopItem({
	id: WorkshopItemId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b91"),
	kind: "tool",
	name: "Calipers",
	place: Option.some("drawer 1"),
	note: Option.some("spare"),
	level: Option.none(),
	expenseId: Option.some(ExpenseId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b80")),
	createdAt: new Date(0),
	updatedAt: new Date(0),
})

const glue = new WorkshopItem({
	...calipers,
	id: WorkshopItemId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b92"),
	kind: "supply",
	name: "CA glue",
	level: Option.some("low"),
})

const update = (input: typeof UpdateWorkshopItemInput.Encoded) =>
	Schema.decodeUnknownEffect(UpdateWorkshopItemInput)(input).pipe(
		Effect.flatMap(updateWorkshopItem),
	)

describe("updateWorkshopItem", () => {
	it.effect("sets have on an item that becomes a supply, unless a level is given", () =>
		Effect.gen(function* () {
			const defaulted = yield* update({ id: calipers.id, kind: "supply" })
			yield* update({ id: calipers.id, kind: "tool" })
			const given = yield* update({ id: calipers.id, kind: "supply", level: "out" })

			expect(defaulted.level).toStrictEqual(Option.some("have"))
			expect(given.level).toStrictEqual(Option.some("out"))
		}).pipe(Effect.provide(makeWorkshopLive([calipers]))),
	)

	it.effect("clears the level of an item that stops being a supply", () =>
		Effect.gen(function* () {
			const tool = yield* update({ id: glue.id, kind: "tool" })

			expect(tool.level).toStrictEqual(Option.none())
		}).pipe(Effect.provide(makeWorkshopLive([glue]))),
	)

	it.effect("keeps the level of a supply whose kind is sent again", () =>
		Effect.gen(function* () {
			const supply = yield* update({ id: glue.id, kind: "supply" })

			expect(supply.level).toStrictEqual(Option.some("low"))
		}).pipe(Effect.provide(makeWorkshopLive([glue]))),
	)

	it.effect("refuses a level for an item that is, or becomes, a tool", () =>
		Effect.gen(function* () {
			const stays = yield* Effect.flip(update({ id: calipers.id, level: "low" }))
			const becomes = yield* Effect.flip(update({ id: glue.id, kind: "tool", level: "low" }))

			expect(stays).toStrictEqual(new LevelRequiresSupply({ kind: "tool" }))
			expect(becomes).toStrictEqual(new LevelRequiresSupply({ kind: "tool" }))
		}).pipe(Effect.provide(makeWorkshopLive([calipers, glue]))),
	)

	it.effect("clears the place, note and receipt on null and leaves them alone when omitted", () =>
		Effect.gen(function* () {
			const kept = yield* update({ id: glue.id, level: "out" })
			const cleared = yield* update({ id: glue.id, place: null, note: null, expenseId: null })

			expect(kept).toStrictEqual(new WorkshopItem({ ...glue, level: Option.some("out") }))
			expect(cleared).toStrictEqual(
				new WorkshopItem({
					...kept,
					place: Option.none(),
					note: Option.none(),
					expenseId: Option.none(),
				}),
			)
		}).pipe(Effect.provide(makeWorkshopLive([glue]))),
	)

	it.effect("refuses another item's name but lets an item change its own capital letters", () =>
		Effect.gen(function* () {
			const error = yield* Effect.flip(update({ id: glue.id, name: "CALIPERS" }))
			const renamed = yield* update({ id: glue.id, name: "ca glue" })

			expect(error).toStrictEqual(new DuplicateWorkshopItemName({ name: "CALIPERS" }))
			expect(renamed.name).toBe("ca glue")
		}).pipe(Effect.provide(makeWorkshopLive([calipers, glue]))),
	)

	it.effect("reports an id that no item has", () =>
		Effect.gen(function* () {
			const error = yield* Effect.flip(update({ id: newItemId, note: "x" }))

			expect(error).toStrictEqual(new WorkshopItemNotFound({ id: WorkshopItemId.make(newItemId) }))
		}).pipe(Effect.provide(makeWorkshopLive([glue]))),
	)
})
