import { describe, expect, it } from "@effect/vitest"
import { Effect, Option } from "effect"
import { DesignId } from "../../domain/models/design"
import { PlateRecord } from "../../domain/models/plate"
import { PlateId } from "../../domain/models/plate-id"
import { PlateInUse } from "../../domain/models/plate-in-use"
import { Slug } from "../../domain/models/values"
import { deletePlate } from "./delete-plate"
import { makePlates } from "./in-memory-plates"

const body = new PlateRecord({
	id: PlateId.make("01902d4e-7a1c-7c3f-bf2a-0000000000c1"),
	designId: DesignId.make("01902d4e-7a1c-7c3f-bf2a-0000000000b1"),
	designSlug: Slug.make("hotel"),
	name: "body",
	minutes: Option.none(),
	notes: Option.none(),
	outputs: [],
	filaments: [],
	slice: Option.none(),
	outputsChangedAt: Option.none(),
	nozzleDiameterMm: Option.none(),
	bedType: Option.none(),
	createdAt: new Date(0),
	updatedAt: new Date(0),
})

describe("deletePlate", () => {
	it.effect("removes a plate nothing uses", () => {
		const { live, removed } = makePlates({ plates: [body] })

		return Effect.gen(function* () {
			yield* deletePlate({ id: body.id })

			expect(removed).toEqual([body.id])
		}).pipe(Effect.provide(live))
	})

	it.effect("keeps a plate that was printed", () => {
		const { live, removed } = makePlates({ plates: [body], printed: [body.id] })

		return Effect.gen(function* () {
			const error = yield* Effect.flip(deletePlate({ id: body.id }))

			expect(error).toStrictEqual(
				new PlateInUse({ id: body.id, name: "body", usedBy: "print_job" }),
			)
			expect(removed).toEqual([])
		}).pipe(Effect.provide(live))
	})

	it.effect("keeps a plate that a queue entry names", () => {
		const { live, removed } = makePlates({ plates: [body], queued: [body.id] })

		return Effect.gen(function* () {
			const error = yield* Effect.flip(deletePlate({ id: body.id }))

			expect(error).toStrictEqual(
				new PlateInUse({ id: body.id, name: "body", usedBy: "queue_entry" }),
			)
			expect(removed).toEqual([])
		}).pipe(Effect.provide(live))
	})
})
