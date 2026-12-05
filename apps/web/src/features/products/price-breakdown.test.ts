import { describe, expect, it } from "vitest"
import { priceBreakdown } from "@/features/products/price-breakdown"
import { ListingCost } from "@/models/design-costs"
import { ProductCostBreakdown } from "@/models/product-cost"

const listing = (fields: Partial<ConstructorParameters<typeof ListingCost>[0]> = {}) =>
	new ListingCost({
		listingId: "listing",
		platformKey: "creema",
		status: "live",
		priceYen: 3480,
		feeYen: 348,
		packagingYen: 150,
		unitCostYen: 400,
		unitCostBasis: "actual",
		leftYen: 2582,
		gaps: [],
		...fields,
	})

const cost = new ProductCostBreakdown({
	itemsProduced: 4,
	unitCostYen: 400,
	madeOf: [
		{ kind: "filament", name: "pla-white", grams: 52.5, quantity: undefined, costYen: 320 },
		{
			kind: "electricity",
			name: "electricity",
			grams: undefined,
			quantity: undefined,
			costYen: 30,
		},
		{ kind: "failures", name: "failures", grams: undefined, quantity: undefined, costYen: 50 },
	],
	boughtWith: [
		{ kind: "part", name: "Magnet", grams: undefined, quantity: 2, costYen: 50 },
		{ kind: "packaging", name: "Box", grams: undefined, quantity: 1, costYen: 100 },
	],
})

const filamentName = (key: string) => (key === "pla-white" ? "Jade White" : key)

describe("priceBreakdown", () => {
	it("splits the item into its printing and its bought parts, and the amounts add up to what is left", () => {
		const breakdown = priceBreakdown({ listing: listing(), cost, filamentName })

		expect(breakdown.item.lines.map((entry) => [entry.label, entry.yen, entry.detail])).toEqual([
			["Jade White", 320, "52.5 g"],
			["Electricity", 30, undefined],
			["Share of failed prints", 50, undefined],
			["Magnet", 50, "× 2"],
		])
		expect(breakdown.packaging).toEqual({
			yen: 100,
			lines: [{ key: "packaging-0", label: "Box", yen: 100, detail: undefined }],
		})
		expect(breakdown.item.yen).toBe(450)
		expect(breakdown.split).toEqual({ feeYen: 348, packagingYen: 100, itemYen: 450, leftYen: 2582 })

		const split = breakdown.split

		expect(split && split.feeYen + split.packagingYen + split.itemYen + split.leftYen).toBe(3480)
	})

	it("shows an estimate as one printing line", () => {
		const breakdown = priceBreakdown({
			listing: listing({ unitCostBasis: "estimate", unitCostYen: 380, leftYen: 2602 }),
			cost: new ProductCostBreakdown({
				...cost,
				itemsProduced: 0,
				unitCostYen: undefined,
				madeOf: [],
			}),
			filamentName,
		})

		expect(breakdown.item.lines[0]).toEqual({
			key: "printing",
			label: "Printing, estimated",
			yen: 380,
			detail: "no item finished yet",
		})
	})

	it("leaves unknown amounts and the split out", () => {
		const breakdown = priceBreakdown({
			listing: listing({
				feeYen: undefined,
				packagingYen: undefined,
				unitCostYen: undefined,
				unitCostBasis: undefined,
				leftYen: undefined,
				gaps: ["fee_rule", "packaging", "unit_cost"],
			}),
			cost: new ProductCostBreakdown({
				itemsProduced: 0,
				unitCostYen: undefined,
				madeOf: [],
				boughtWith: [],
			}),
			filamentName,
		})

		expect(breakdown.feeYen).toBeUndefined()
		expect(breakdown.packaging.yen).toBeUndefined()
		expect(breakdown.item).toEqual({
			yen: undefined,
			lines: [{ key: "printing", label: "Printing", yen: undefined, detail: undefined }],
		})
		expect(breakdown.split).toBeUndefined()
		expect(breakdown.gaps).toEqual(["fee_rule", "packaging", "unit_cost"])
	})
})
