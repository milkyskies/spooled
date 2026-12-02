import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { DesignId } from "../models/design"
import { PlateRecord } from "../models/plate"
import { PlateId } from "../models/plate-id"
import { ProductId } from "../models/product"
import { Sku, Slug } from "../models/values"
import { setStartedAt } from "./plate-set"

const hotelId = ProductId.make("01902d4e-7a1c-7c3f-bf2a-0000000000a1")
const lidId = ProductId.make("01902d4e-7a1c-7c3f-bf2a-0000000000a2")

type Listed = { readonly productId: ProductId; readonly way: number; readonly joinedAt?: string }

const plate = (created: string, outputs: ReadonlyArray<Listed>) =>
	new PlateRecord({
		id: PlateId.make("01902d4e-7a1c-7c3f-bf2a-0000000000c1"),
		designId: DesignId.make("01902d4e-7a1c-7c3f-bf2a-0000000000b1"),
		designSlug: Slug.make("hotel"),
		name: "body",
		minutes: Option.none(),
		notes: Option.none(),
		outputs: outputs.map(({ productId, way, joinedAt }) => ({
			productId,
			productSku: Sku.make(productId === hotelId ? "HOTEL" : "LID"),
			quantity: 1,
			way,
			...(joinedAt === undefined ? {} : { joinedAt: new Date(joinedAt) }),
		})),
		filaments: [],
		slice: Option.none(),
		nozzleDiameterMm: Option.none(),
		bedType: Option.none(),
		createdAt: new Date(created),
		updatedAt: new Date(created),
	})

describe("setStartedAt", () => {
	it("starts over when the newest plate was created", () => {
		const set = [
			plate("2026-09-01", [{ productId: hotelId, way: 1 }]),
			plate("2026-10-01", [{ productId: hotelId, way: 1 }]),
		]

		expect(setStartedAt(set, hotelId)).toEqual(new Date("2026-10-01"))
	})

	it("starts over when an older plate joined the set by changing what it prints", () => {
		const set = [
			plate("2026-08-01", [{ productId: hotelId, way: 1, joinedAt: "2026-11-01" }]),
			plate("2026-10-01", [{ productId: hotelId, way: 1 }]),
		]

		expect(setStartedAt(set, hotelId)).toEqual(new Date("2026-11-01"))
	})

	it("keeps the start of a set the plate stayed in while it moved another product between ways", () => {
		const moved = plate("2026-08-01", [
			{ productId: hotelId, way: 1 },
			{ productId: lidId, way: 2, joinedAt: "2026-11-01" },
		])

		expect(setStartedAt([moved], hotelId)).toEqual(new Date("2026-08-01"))
		expect(setStartedAt([moved], lidId)).toEqual(new Date("2026-11-01"))
	})
})
