import { describe, expect, it } from "@effect/vitest"
import { Effect, Option, Schema } from "effect"
import { DuplicateWorkshopItemName } from "../../domain/models/duplicate-workshop-item-name"
import { LevelRequiresSupply } from "../../domain/models/level-requires-supply"
import { WorkshopItem, WorkshopItemId } from "../../domain/models/workshop-item"
import { CreateWorkshopItemInput, createWorkshopItem } from "./create-workshop-item"
import { makeWorkshopLive } from "./in-memory-workshop"

const glue = new WorkshopItem({
	id: WorkshopItemId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b92"),
	kind: "supply",
	name: "CA glue",
	place: Option.none(),
	note: Option.none(),
	level: Option.some("low"),
	expenseId: Option.none(),
	createdAt: new Date(0),
	updatedAt: new Date(0),
})

const create = (input: typeof CreateWorkshopItemInput.Encoded) =>
	Schema.decodeUnknownEffect(CreateWorkshopItemInput)(input).pipe(
		Effect.flatMap(createWorkshopItem),
	)

describe("createWorkshopItem", () => {
	it.effect("starts a supply at have", () =>
		Effect.gen(function* () {
			const screws = yield* create({ kind: "supply", name: "Screws" })

			expect(screws.level).toStrictEqual(Option.some("have"))
		}).pipe(Effect.provide(makeWorkshopLive([]))),
	)

	it.effect("leaves a tool without a level", () =>
		Effect.gen(function* () {
			const pliers = yield* create({ kind: "tool", name: "Pliers" })

			expect(pliers.level).toStrictEqual(Option.none())
		}).pipe(Effect.provide(makeWorkshopLive([]))),
	)

	it.effect("refuses a level for equipment", () =>
		Effect.gen(function* () {
			const error = yield* Effect.flip(create({ kind: "equipment", name: "Dryer", level: "have" }))

			expect(error).toStrictEqual(new LevelRequiresSupply({ kind: "equipment" }))
		}).pipe(Effect.provide(makeWorkshopLive([]))),
	)

	it.effect("trims the name, full-width spaces included, before comparing it", () =>
		Effect.gen(function* () {
			const error = yield* Effect.flip(create({ kind: "tool", name: " ca GLUE　" }))

			expect(error).toStrictEqual(new DuplicateWorkshopItemName({ name: "ca GLUE" }))
		}).pipe(Effect.provide(makeWorkshopLive([glue]))),
	)
})
