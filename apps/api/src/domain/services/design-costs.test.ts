import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { DesignId } from "../models/design"
import { FilamentId } from "../models/filament"
import { ListingId, ListingRecord } from "../models/listing"
import { PlateRecord } from "../models/plate"
import { PlateId } from "../models/plate-id"
import { PlatformId } from "../models/platform"
import { PrintJobRecord, type PrintOutcome, type PrintPurpose } from "../models/print-job"
import { PrintJobId } from "../models/print-job-id"
import { Product, ProductId } from "../models/product"
import { defaultSettings, ElectricityYenPerKwh, PrinterWatts, Settings } from "../models/settings"
import { ListedSpool, SpoolId } from "../models/spool"
import { CalendarDate, FilamentKey, Grams, PositiveGrams, Sku, Slug, Yen } from "../models/values"
import { type DesignCostBooks, designCosts } from "./design-costs"

const uuid = (suffix: string) => `01902d4e-7a1c-7c3f-bf2a-0000000000${suffix}`

const design = { id: DesignId.make(uuid("b1")), slug: Slug.make("hotel") }
const otherDesign = DesignId.make(uuid("b2"))
const marble = FilamentKey.make("petg-marble")

const hotel = new Product({
	id: ProductId.make(uuid("a1")),
	designId: design.id,
	sku: Sku.make("HOTEL"),
	name: "Hotel",
	variant: Option.none(),
	status: "active",
	stockTarget: Option.none(),
	createdAt: new Date(0),
	updatedAt: new Date(0),
})

const body = new PlateRecord({
	id: PlateId.make(uuid("c1")),
	designId: design.id,
	designSlug: design.slug,
	name: "body",
	minutes: Option.some(60),
	notes: Option.none(),
	outputs: [{ productId: hotel.id, productSku: hotel.sku, quantity: 2, way: 1 }],
	filaments: [
		{
			filamentKey: marble,
			grams: PositiveGrams.make(100),
			temperatures: Option.none(),
			position: Option.none(),
		},
	],
	slice: Option.none(),
	nozzleDiameterMm: Option.none(),
	bedType: Option.none(),
	createdAt: new Date(0),
	updatedAt: new Date(0),
})

const spool = new ListedSpool({
	id: SpoolId.make(uuid("d1")),
	filamentId: FilamentId.make(uuid("f1")),
	filamentKey: marble,
	shop: "Amazon",
	purchasedOn: CalendarDate.make("2026-10-01"),
	priceYen: Yen.make(2000),
	netGrams: PositiveGrams.make(1000),
	remainingGrams: Grams.make(500),
	status: "open",
	notes: Option.none(),
	createdAt: new Date(0),
	updatedAt: new Date(0),
})

const listing = new ListingRecord({
	id: ListingId.make(uuid("e1")),
	productId: hotel.id,
	productSku: hotel.sku,
	platformId: PlatformId.make(uuid("91")),
	platformKey: "minne",
	priceYen: Yen.make(1500),
	url: Option.none(),
	status: "live",
	startedOn: Option.none(),
	endedOn: Option.none(),
	shipWithinDays: Option.none(),
	productName: hotel.name,
	productVariant: hotel.variant,
	designId: design.id,
	designSlug: design.slug,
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

const job = ({
	purpose = "stock",
	outcome = "success",
	grams = 100,
	made = 0,
	designId = design.id,
}: {
	readonly purpose?: PrintPurpose
	readonly outcome?: PrintOutcome
	readonly grams?: number
	readonly made?: number
	readonly designId?: DesignId
} = {}) =>
	new PrintJobRecord({
		id: PrintJobId.make(uuid("80")),
		designId: Option.some(designId),
		designSlug: Option.some(design.slug),
		printerJobId: Option.none(),
		needsReview: false,
		startedOutside: false,
		outsideStart: Option.none(),
		reviewNote: Option.none(),
		gramsEstimate: Option.none(),
		startedAt: new Date(0),
		finishedAt: Option.none(),
		minutes: Option.some(60),
		plate: Option.none(),
		failureReason: Option.none(),
		source: "manual",
		outcome,
		purpose,
		notes: Option.none(),
		filaments:
			grams === 0
				? []
				: [
						{
							spoolId: spool.id,
							filamentKey: marble,
							grams: PositiveGrams.make(grams),
							spoolPriceYen: spool.priceYen,
							spoolNetGrams: spool.netGrams,
						},
					],
		outputs: made === 0 ? [] : [{ productId: hotel.id, productSku: hotel.sku, quantity: made }],
		plateId: Option.none(),
		plateOutputs: [],
		leftNozzleId: Option.none(),
		rightNozzleId: Option.none(),
		bedId: Option.none(),
		leftNozzleKey: Option.none(),
		rightNozzleKey: Option.none(),
		bedKey: Option.none(),
		createdAt: new Date(0),
		updatedAt: new Date(0),
	})

// 100 W for an hour at ¥50 a kilowatt hour is ¥5, and 100 g at ¥2 a gram is ¥200.
const books: DesignCostBooks = {
	plates: [body],
	products: [hotel],
	jobs: [],
	spools: [spool],
	stock: [],
	listings: [listing],
	packaging: [],
	fees: [],
	settings: new Settings({
		...defaultSettings,
		printerWatts: PrinterWatts.make(100),
		electricityYenPerKwh: ElectricityYenPerKwh.make(50),
	}),
	today: CalendarDate.make("2026-11-30"),
}

const yen = (amount: number) => Option.some(Yen.make(amount))

describe("designCosts", () => {
	it("counts every print of the design, lost and own ones included, in total and by purpose", () => {
		const jobs = [
			job(),
			job({ outcome: "failed", grams: 10 }),
			job({ purpose: "personal", grams: 50 }),
			job({ designId: otherDesign }),
		]
		const costs = designCosts(design, { ...books, jobs })

		expect(costs.printCount).toBe(3)
		expect(costs.spentYen).toEqual(yen(205 + 25 + 105))
		expect(costs.spentByPurpose).toEqual([
			{ purpose: "stock", printCount: 2, spentYen: yen(230) },
			{ purpose: "personal", printCount: 1, spentYen: yen(105) },
		])
	})

	it("counts the prints whose full cost is not known", () => {
		const costs = designCosts(design, { ...books, jobs: [job(), job({ grams: 0 })] })

		expect(costs.printsMissingRecords).toBe(1)
	})

	it("spends an unknown amount, not nothing, on prints without any record", () => {
		const bare = new PrintJobRecord({ ...job({ grams: 0 }), minutes: Option.none() })

		expect(designCosts(design, { ...books, jobs: [bare] }).spentYen).toEqual(Option.none())
		expect(designCosts(design, { ...books, jobs: [bare, job()] }).spentYen).toEqual(yen(205))
		expect(designCosts(design, books).spentYen).toEqual(yen(0))
	})

	it("prices a listing at the estimate until an item was made, and at the actual cost after", () => {
		const [estimated] = designCosts(design, books).products
		const [made] = designCosts(design, {
			...books,
			jobs: [job({ grams: 200, made: 2 })],
		}).products

		expect(estimated?.listings[0]?.unitCostYen).toEqual(yen(103))
		expect(estimated?.listings[0]?.unitCostBasis).toEqual(Option.some("estimate"))
		expect(made?.listings[0]?.unitCostYen).toEqual(yen(203))
		expect(made?.listings[0]?.unitCostBasis).toEqual(Option.some("actual"))
	})

	it("finds a product's plate in another design but keeps it out of this design's plates", () => {
		const elsewhere = new PlateRecord({ ...body, designId: otherDesign })
		const costs = designCosts(design, { ...books, plates: [elsewhere] })

		expect(costs.plates).toEqual([])
		expect(costs.allPlatesOnce.gaps).toEqual(["no_plates"])
		expect(costs.products[0]?.estimatedUnitCost.costYen).toEqual(yen(103))
	})
})
