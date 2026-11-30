import { describe, expect, it } from "vitest"
import {
	designEstimate,
	estimateWording,
	listingGapWording,
	priceWording,
	spentWording,
	yenOrUnknown,
} from "@/features/designs/cost-wording"
import {
	CostEstimate,
	DesignCosts,
	type EstimateGap,
	ListingCost,
	type ListingStatus,
	ProductCosts,
} from "@/models/design-costs"

const filamentName = (key: string) => (key === "tpu-red" ? "TPU Red" : key)

const known = (costYen: number, electricityIncluded = true) =>
	new CostEstimate({ costYen, gaps: [], neverBought: [], electricityIncluded })

const missing = (gap: EstimateGap, neverBought: ReadonlyArray<string> = []) =>
	new CostEstimate({ costYen: undefined, gaps: [gap], neverBought, electricityIncluded: true })

const listing = (priceYen: number, status: ListingStatus) =>
	new ListingCost({
		listingId: `${priceYen}-${status}`,
		platformKey: "minne",
		status,
		priceYen,
		feeYen: undefined,
		packagingYen: undefined,
		unitCostYen: undefined,
		unitCostBasis: undefined,
		leftYen: undefined,
		gaps: ["fee_rule", "packaging"],
	})

const product = (
	estimatedUnitCost: CostEstimate,
	listings: ReadonlyArray<ListingCost> = [],
	active = true,
) =>
	new ProductCosts({
		sku: "SKU",
		name: "Product",
		active,
		stock: 0,
		estimatedUnitCost,
		itemsProduced: 0,
		actualUnitCostYen: undefined,
		listings,
	})

const costs = (fields: Partial<ConstructorParameters<typeof DesignCosts>[0]>) =>
	new DesignCosts({
		designSlug: "design",
		plates: [],
		allPlatesOnce: missing("no_plates"),
		products: [],
		printCount: 0,
		spentYen: undefined,
		spentByPurpose: [],
		printsMissingRecords: 0,
		...fields,
	})

describe("estimateWording", () => {
	it("says why a cost is unknown", () => {
		const notes = [
			missing("no_plates"),
			missing("no_filaments"),
			missing("filament_never_bought", ["tpu-red"]),
		].map((estimate) => estimateWording(estimate, filamentName))

		expect(notes).toEqual([
			{ value: "Unknown", note: "No plates yet" },
			{ value: "Unknown", note: "No grams yet" },
			{ value: "Unknown", note: "TPU Red never bought" },
		])
	})

	it("says when electricity is left out", () => {
		expect(estimateWording(known(72, false), filamentName)).toEqual({
			value: "￥72",
			note: "Electricity left out, minutes missing",
		})
	})

	it("shows a real zero as zero", () => {
		expect(estimateWording(known(0), filamentName).value).toBe("￥0")
		expect(yenOrUnknown(undefined)).toBe("Unknown")
	})
})

describe("designEstimate", () => {
	it("prices one item of a design that sells, and counts the unknown products", () => {
		const wording = designEstimate(
			costs({
				products: [product(known(195)), product(known(210)), product(missing("no_plates"))],
			}),
			filamentName,
		)

		expect(wording).toEqual({ value: "￥195–￥210 each", note: "1 of 3 products unknown" })
	})

	it("leaves retired products out", () => {
		const wording = designEstimate(
			costs({ products: [product(known(195)), product(known(900), [], false)] }),
			filamentName,
		)

		expect(wording.value).toBe("￥195 each")
	})

	it("prices every plate once for a design without products", () => {
		const plates = ["one", "two"].map((plateId) => ({ plateId, estimate: known(50) }))

		expect(designEstimate(costs({ plates, allPlatesOnce: known(100) }), filamentName).value).toBe(
			"￥100 for 2 plates",
		)
	})

	it("says a design without plates has none", () => {
		expect(designEstimate(costs({}), filamentName)).toEqual({
			value: "Unknown",
			note: "No plates yet",
		})
	})
})

describe("spentWording", () => {
	it("tells no prints, unknown, at least and exact apart", () => {
		const values = [
			costs({}),
			costs({ printCount: 1, printsMissingRecords: 1 }),
			costs({ printCount: 2, printsMissingRecords: 1, spentYen: 79 }),
			costs({ printCount: 2, spentYen: 0 }),
		].map((entry) => spentWording(entry).value)

		expect(values).toEqual(["Not printed yet", "Unknown", "At least ￥79", "￥0"])
	})
})

describe("priceWording", () => {
	it("prefers live listings, then says the price is not live", () => {
		expect(
			priceWording([
				product(known(1), [listing(1500, "live"), listing(1650, "live"), listing(9000, "draft")]),
			]),
		).toBe("￥1,500–￥1,650")
		expect(priceWording([product(known(1), [listing(1500, "draft")])])).toBe("￥1,500, not live")
		expect(priceWording([product(known(1), [listing(1500, "ended")])])).toBe("Not listed")
	})
})

describe("listingGapWording", () => {
	it("names every missing piece", () => {
		expect(listingGapWording(listing(1500, "live"))).toBe("No fee recorded; no packaging recorded")
	})
})
