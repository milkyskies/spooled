import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { DesignId } from "../models/design"
import { FilamentId } from "../models/filament"
import { type PlateFilament, PlateRecord } from "../models/plate"
import { PlateId } from "../models/plate-id"
import { ProductId } from "../models/product"
import { defaultSettings, ElectricityYenPerKwh, PrinterWatts, Settings } from "../models/settings"
import { ListedSpool, SpoolId } from "../models/spool"
import { CalendarDate, FilamentKey, Grams, PositiveGrams, Sku, Slug, Yen } from "../models/values"
import { type EstimateBooks, estimatedUnitCost, plateCost, roundEstimate } from "./plate-cost"

const uuid = (suffix: string) => `01902d4e-7a1c-7c3f-bf2a-0000000000${suffix}`

const marble = FilamentKey.make("petg-marble")
const red = FilamentKey.make("tpu-red")
const hotel = ProductId.make(uuid("a1"))
const tray = ProductId.make(uuid("a2"))

const spool = (suffix: string, purchasedOn: string, priceYen: number, key = marble) =>
	new ListedSpool({
		id: SpoolId.make(uuid(suffix)),
		filamentId: FilamentId.make(uuid("f1")),
		filamentKey: key,
		shop: "Amazon",
		purchasedOn: CalendarDate.make(purchasedOn),
		priceYen: Yen.make(priceYen),
		netGrams: PositiveGrams.make(1000),
		remainingGrams: Grams.make(0),
		status: "empty",
		notes: Option.none(),
		createdAt: new Date(0),
		updatedAt: new Date(0),
	})

const uses = (key: FilamentKey, grams: number): PlateFilament => ({
	filamentKey: key,
	grams: PositiveGrams.make(grams),
	temperatures: Option.none(),
	position: Option.none(),
})

const plate = ({
	minutes = Option.some(60),
	filaments = [uses(marble, 100)],
	outputs = [],
	way = 1,
}: {
	readonly way?: number
	readonly minutes?: Option.Option<number>
	readonly filaments?: ReadonlyArray<PlateFilament>
	readonly outputs?: ReadonlyArray<readonly [ProductId, number]>
} = {}) =>
	new PlateRecord({
		id: PlateId.make(uuid("c1")),
		designId: DesignId.make(uuid("b1")),
		designSlug: Slug.make("hotel"),
		name: "body",
		minutes,
		notes: Option.none(),
		outputs: outputs.map(([productId, quantity]) => ({
			productId,
			productSku: Sku.make("SKU"),
			quantity,
			way,
		})),
		filaments,
		slice: Option.none(),
		nozzleDiameterMm: Option.none(),
		bedType: Option.none(),
		createdAt: new Date(0),
		updatedAt: new Date(0),
	})

// 100 W for an hour at ¥50 a kilowatt hour is ¥5.
const books: EstimateBooks = {
	spools: [spool("d1", "2026-10-01", 1800), spool("d2", "2026-03-01", 2400)],
	settings: new Settings({
		...defaultSettings,
		printerWatts: PrinterWatts.make(100),
		electricityYenPerKwh: ElectricityYenPerKwh.make(50),
	}),
}

const yen = (amount: number) => Option.some(Yen.make(amount))

describe("plateCost", () => {
	it("prices the grams at the most recently purchased spool and adds electricity", () => {
		const estimate = roundEstimate(plateCost(plate(), books))

		expect(estimate).toEqual({
			costYen: yen(185),
			gaps: [],
			neverBought: [],
			electricityIncluded: true,
		})
	})

	it("takes the newer record of two spools bought the same day", () => {
		const sameDay = [spool("d4", "2026-10-01", 3000), spool("d3", "2026-10-01", 1000)]

		expect(roundEstimate(plateCost(plate(), { ...books, spools: sameDay })).costYen).toEqual(
			yen(305),
		)
	})

	it("leaves electricity out and says so when the minutes are missing", () => {
		const estimate = roundEstimate(plateCost(plate({ minutes: Option.none() }), books))

		expect(estimate.costYen).toEqual(yen(180))
		expect(estimate.electricityIncluded).toBe(false)
	})

	it("is unknown without filaments, rather than electricity alone", () => {
		const estimate = plateCost(plate({ filaments: [] }), books)

		expect(estimate.cost).toEqual(Option.none())
		expect(estimate.gaps).toEqual(["no_filaments"])
	})

	it("is unknown when one of its filaments was never bought, and names that one", () => {
		const estimate = plateCost(plate({ filaments: [uses(marble, 100), uses(red, 5)] }), books)

		expect(estimate.cost).toEqual(Option.none())
		expect(estimate.gaps).toEqual(["filament_never_bought"])
		expect(estimate.neverBought).toEqual([red])
	})
})

describe("estimatedUnitCost", () => {
	it("splits a plate over all the items it lists, whatever the product", () => {
		const shared = plate({
			outputs: [
				[hotel, 1],
				[tray, 4],
			],
		})

		expect(roundEstimate(estimatedUnitCost(hotel, [shared], books)).costYen).toEqual(yen(37))
	})

	it("sums the plates of a set and rounds only the sum", () => {
		const third = plate({
			minutes: Option.some(0),
			filaments: [uses(marble, 0.5)],
			outputs: [[hotel, 2]],
		})

		expect(roundEstimate(estimatedUnitCost(hotel, [third, third, third], books)).costYen).toEqual(
			yen(1),
		)
	})

	it("estimates a product with alternative plates from its lowest way", () => {
		const single = plate({ outputs: [[hotel, 1]] })
		const big = plate({ filaments: [uses(marble, 1)], outputs: [[hotel, 4]], way: 2 })

		expect(roundEstimate(estimatedUnitCost(hotel, [big, single], books)).costYen).toEqual(
			roundEstimate(estimatedUnitCost(hotel, [single], books)).costYen,
		)
	})

	it("is unknown when one plate of the set is unknown", () => {
		const known = plate({ outputs: [[hotel, 1]] })
		const unknown = plate({ filaments: [], outputs: [[hotel, 1]] })
		const estimate = estimatedUnitCost(hotel, [known, unknown], books)

		expect(estimate.cost).toEqual(Option.none())
		expect(estimate.gaps).toEqual(["no_filaments"])
	})

	it("is unknown for a product no plate lists", () => {
		const estimate = estimatedUnitCost(tray, [plate({ outputs: [[hotel, 1]] })], books)

		expect(estimate.cost).toEqual(Option.none())
		expect(estimate.gaps).toEqual(["no_plates"])
	})
})
