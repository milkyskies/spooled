import { describe, expect, it } from "@effect/vitest"
import { Effect, Option, Schema } from "effect"
import { DesignId } from "../../domain/models/design"
import { DuplicatePlateName } from "../../domain/models/duplicate-plate-name"
import { FilamentNotFound } from "../../domain/models/filament-not-found"
import { PlateRecord } from "../../domain/models/plate"
import { PlateHasPrintJobs } from "../../domain/models/plate-has-print-jobs"
import { PlateId } from "../../domain/models/plate-id"
import { PlateSetQuantityMismatch } from "../../domain/models/plate-set-quantity-mismatch"
import { Product, ProductId } from "../../domain/models/product"
import { FilamentKey, Sku, Slug } from "../../domain/models/values"
import { makePlates } from "./in-memory-plates"
import { UpdatePlateInput, updatePlate } from "./update-plate"

const uuid = (suffix: string) => `01902d4e-7a1c-7c3f-bf2a-0000000000${suffix}`

const designId = DesignId.make(uuid("b1"))

const hotel = new Product({
	id: ProductId.make(uuid("a1")),
	designId,
	sku: Sku.make("HOTEL"),
	name: "Hotel",
	variant: Option.none(),
	status: "active",
	stockTarget: Option.none(),
	createdAt: new Date(0),
	updatedAt: new Date(0),
})

const plate = (suffix: string, name: string, quantity?: number) =>
	new PlateRecord({
		id: PlateId.make(uuid(suffix)),
		designId,
		designSlug: Slug.make("hotel"),
		name,
		minutes: Option.none(),
		notes: Option.none(),
		outputs:
			quantity === undefined
				? []
				: [{ productId: hotel.id, productSku: hotel.sku, quantity, way: 1 }],
		filaments: [],
		slice: Option.none(),
		outputsChangedAt: Option.none(),
		nozzleDiameterMm: Option.none(),
		bedType: Option.none(),
		createdAt: new Date(0),
		updatedAt: new Date(0),
	})

const body = plate("c1", "body", 2)
const lid = plate("c2", "lid", 2)
const spare = plate("c3", "spare")

const update = (input: typeof UpdatePlateInput.Encoded) =>
	Schema.decodeUnknownEffect(UpdatePlateInput)(input).pipe(Effect.flatMap(updatePlate))

describe("updatePlate", () => {
	it.effect("refuses to change what a printed plate prints", () => {
		const { live, patches } = makePlates({ plates: [body], products: [hotel], printed: [body.id] })

		return Effect.gen(function* () {
			const error = yield* Effect.flip(update({ id: body.id, outputs: [] }))

			expect(error).toStrictEqual(new PlateHasPrintJobs({ id: body.id, name: "body" }))
			expect(patches).toEqual([])
		}).pipe(Effect.provide(live))
	})

	it.effect("takes the same list again on a printed plate without restarting its count", () => {
		const { live, patches } = makePlates({ plates: [body], products: [hotel], printed: [body.id] })

		return Effect.gen(function* () {
			yield* update({
				id: body.id,
				name: "body-v2",
				outputs: [{ productSku: "HOTEL", quantity: 2 }],
			})

			expect(patches).toEqual([{ name: "body-v2" }])
		}).pipe(Effect.provide(live))
	})

	it.effect("holds a new output to the quantity the product's other plates list", () => {
		const { live } = makePlates({ plates: [body, spare], products: [hotel] })

		return Effect.gen(function* () {
			const error = yield* Effect.flip(
				update({ id: spare.id, outputs: [{ productSku: "HOTEL", quantity: 3 }] }),
			)

			expect(error).toStrictEqual(
				new PlateSetQuantityMismatch({
					sku: hotel.sku,
					quantity: 3,
					plateName: "body",
					plateQuantity: 2,
				}),
			)
		}).pipe(Effect.provide(live))
	})

	it.effect("does not hold a plate to its own old quantity", () => {
		const { live, patches } = makePlates({ plates: [body], products: [hotel] })

		return Effect.gen(function* () {
			yield* update({ id: body.id, outputs: [{ productSku: "HOTEL", quantity: 3 }] })

			expect(patches).toEqual([{ outputs: [{ productId: hotel.id, quantity: 3, way: 1 }] }])
		}).pipe(Effect.provide(live))
	})

	it.effect("refuses a name another plate of the design has, and keeps its own", () => {
		const { live } = makePlates({ plates: [body, lid] })

		return Effect.gen(function* () {
			const error = yield* Effect.flip(update({ id: lid.id, name: "body" }))
			yield* update({ id: lid.id, name: "lid" })

			expect(error).toStrictEqual(
				new DuplicatePlateName({ designSlug: Slug.make("hotel"), name: "body" }),
			)
		}).pipe(Effect.provide(live))
	})

	it.effect("refuses a filament that is not recorded", () => {
		const { live, patches } = makePlates({ plates: [body] })

		return Effect.gen(function* () {
			const error = yield* Effect.flip(
				update({ id: body.id, filaments: [{ filamentKey: "petg-mable", grams: 10 }] }),
			)

			expect(error).toStrictEqual(new FilamentNotFound({ key: FilamentKey.make("petg-mable") }))
			expect(patches).toEqual([])
		}).pipe(Effect.provide(live))
	})

	it.effect("refuses a filament listed twice", () => {
		const { live } = makePlates({ plates: [body] })
		const line = { filamentKey: "petg-marble", grams: 10 }

		return Effect.gen(function* () {
			const error = yield* Effect.flip(update({ id: body.id, filaments: [line, line] }))

			expect(String(error)).toContain("each filament key listed once")
		}).pipe(Effect.provide(live))
	})
})
