import { describe, expect, it } from "@effect/vitest"
import { Effect } from "effect"
import { WorkshopItemId } from "../../domain/models/workshop-item"
import { WorkshopItemNotFound } from "../../domain/models/workshop-item-not-found"
import { deleteWorkshopItem } from "./delete-workshop-item"
import { makeWorkshopLive, newItemId } from "./in-memory-workshop"

describe("deleteWorkshopItem", () => {
	it.effect("reports an id that no item has", () =>
		Effect.gen(function* () {
			const id = WorkshopItemId.make(newItemId)

			const error = yield* Effect.flip(deleteWorkshopItem({ id }))

			expect(error).toStrictEqual(new WorkshopItemNotFound({ id }))
		}).pipe(Effect.provide(makeWorkshopLive([]))),
	)
})
