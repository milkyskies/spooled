import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { DesignId } from "../models/design"
import { ListingId, ListingRecord } from "../models/listing"
import { PackagingItemId, type PackagingLine } from "../models/packaging"
import { PlatformFee, PlatformFeeId, PlatformId } from "../models/platform"
import { ProductId } from "../models/product"
import { CalendarDate, Sku, Slug, Yen } from "../models/values"
import { listingCost, type UnitCost } from "./listing-cost"

const uuid = (suffix: string) => `01902d4e-7a1c-7c3f-bf2a-0000000000${suffix}`

const product = ProductId.make(uuid("a1"))
const minne = PlatformId.make(uuid("c1"))

const listing = new ListingRecord({
	id: ListingId.make(uuid("e1")),
	productId: product,
	productSku: Sku.make("HOTEL"),
	platformId: minne,
	platformKey: "minne",
	priceYen: Yen.make(1500),
	url: Option.none(),
	status: "live",
	startedOn: Option.none(),
	endedOn: Option.none(),
	shipWithinDays: Option.none(),
	productName: "Hotel",
	productVariant: Option.none(),
	designId: DesignId.make(uuid("a0")),
	designSlug: Slug.make("hotel"),
	platformName: "minne",
	title: Option.none(),
	description: Option.none(),
	tags: [],
	category: Option.none(),
	material: Option.none(),
	colour: Option.none(),
	dispatchNote: Option.none(),
	shopText: Option.none(),
	shopTextAt: Option.none(),
	prices: [],
	createdAt: new Date(0),
	updatedAt: new Date(0),
})

const fee = (startsOn: string, platformId = minne) =>
	new PlatformFee({
		id: PlatformFeeId.make(uuid("f1")),
		platformId,
		startsOn: CalendarDate.make(startsOn),
		percentBasisPoints: 1056,
		fixedYen: Yen.make(0),
		appliesTo: "items_and_shipping",
		createdAt: new Date(0),
		updatedAt: new Date(0),
	})

const box: PackagingLine = {
	productId: product,
	packagingItemId: PackagingItemId.make(uuid("d1")),
	name: "Box",
	kind: "packaging",
	quantity: 2,
	unitCostYen: Yen.make(40),
}

const actual = (yen: number): Option.Option<UnitCost> =>
	Option.some({ yen: Yen.make(yen), basis: "actual" })

const sale = {
	listing,
	unitCost: actual(200),
	packaging: [box],
	fees: [fee("2026-01-01")],
	today: CalendarDate.make("2026-11-30"),
}

describe("listingCost", () => {
	it("takes the fee, the packaging and the unit cost off the price", () => {
		const cost = listingCost(sale)

		expect(cost.feeYen).toEqual(Option.some(158))
		expect(cost.packagingYen).toEqual(Option.some(80))
		expect(cost.leftYen).toEqual(Option.some(1500 - 158 - 80 - 200))
		expect(cost.gaps).toEqual([])
	})

	it("goes below zero when a sale loses money", () => {
		expect(listingCost({ ...sale, unitCost: actual(2000) }).leftYen).toEqual(Option.some(-738))
	})

	it("says what is missing instead of counting it as free", () => {
		const cost = listingCost({ ...sale, unitCost: Option.none(), packaging: [], fees: [] })

		expect(cost.leftYen).toEqual(Option.none())
		expect(cost.gaps).toEqual(["fee_rule", "packaging", "unit_cost"])
	})

	it("ignores a fee rule that starts tomorrow and one of another platform", () => {
		const fees = [fee("2026-12-01"), fee("2026-01-01", PlatformId.make(uuid("c2")))]

		expect(listingCost({ ...sale, fees }).gaps).toEqual(["fee_rule"])
	})
})
