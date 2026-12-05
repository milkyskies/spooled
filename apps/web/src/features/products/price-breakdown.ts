import type { FilamentName } from "@/features/designs/cost-wording"
import { formatGrams } from "@/lib/format"
import type { ListingCost, ListingGap } from "@/models/design-costs"
import type { CostPart, ProductCostBreakdown } from "@/models/product-cost"

export interface BreakdownLine {
	readonly key: string
	readonly label: string
	readonly detail: string | undefined
	// What the line takes from the price. Undefined when the amount is not known.
	readonly yen: number | undefined
}

export interface CostGroup {
	readonly yen: number | undefined
	readonly lines: ReadonlyArray<BreakdownLine>
}

export interface PriceSplit {
	readonly feeYen: number
	readonly packagingYen: number
	readonly itemYen: number
	readonly leftYen: number
}

// What a sale on one listing leaves, top to bottom: the price, what the shop takes, the packaging, what the item costs, and what is left before shipping.
export interface PriceBreakdown {
	readonly priceYen: number
	readonly feeYen: number | undefined
	readonly packaging: CostGroup
	readonly item: CostGroup
	readonly leftYen: number | undefined
	readonly gaps: ReadonlyArray<ListingGap>
	readonly split: PriceSplit | undefined
}

interface BreakdownInput {
	readonly listing: ListingCost
	readonly cost: ProductCostBreakdown
	readonly filamentName: FilamentName
}

const total = (parts: ReadonlyArray<CostPart>) => parts.reduce((sum, part) => sum + part.costYen, 0)

const line = (key: string, label: string, yen: number | undefined, detail?: string) => ({
	key,
	label,
	yen,
	detail,
})

const quantityDetail = (part: CostPart) =>
	part.quantity !== undefined && part.quantity > 1 ? `× ${part.quantity}` : undefined

const printingLabel = (part: CostPart, filamentName: FilamentName) => {
	switch (part.kind) {
		case "filament":
			return filamentName(part.name)
		case "electricity":
			return "Electricity"
		case "failures":
			return "Share of failed prints"
		case "part":
		case "packaging":
			return part.name
		default: {
			const exhaustive: never = part.kind

			return exhaustive
		}
	}
}

const printingLines = (input: BreakdownInput): ReadonlyArray<BreakdownLine> => {
	const { listing, cost } = input
	const unitCost = listing.unitCostYen

	if (unitCost === undefined) return [line("printing", "Printing", undefined)]

	// The breakdown counts every finished item, as the listing's actual cost does, so its parts add up to that cost only when both agree.
	const partsMatch =
		listing.unitCostBasis === "actual" && cost.unitCostYen === unitCost && cost.madeOf.length > 0

	if (!partsMatch) {
		return listing.unitCostBasis === "estimate"
			? [line("printing", "Printing, estimated", unitCost, "no item finished yet")]
			: [line("printing", "Printing", unitCost)]
	}

	return cost.madeOf.map((part, index) =>
		line(
			`printing-${index}`,
			printingLabel(part, input.filamentName),
			part.costYen,
			part.grams === undefined ? undefined : formatGrams(part.grams),
		),
	)
}

export const priceBreakdown = (input: BreakdownInput): PriceBreakdown => {
	const { listing, cost } = input
	const packaging = cost.boughtWith.filter((part) => part.kind === "packaging")
	const parts = cost.boughtWith.filter((part) => part.kind === "part")
	const packagingYen = total(packaging)
	const partsYen = total(parts)
	const itemYen = listing.unitCostYen === undefined ? undefined : listing.unitCostYen + partsYen

	const split =
		listing.leftYen === undefined || listing.feeYen === undefined || itemYen === undefined
			? undefined
			: { feeYen: listing.feeYen, packagingYen, itemYen, leftYen: listing.leftYen }

	return {
		priceYen: listing.priceYen,
		feeYen: listing.feeYen,
		packaging: {
			yen: listing.packagingYen === undefined ? undefined : packagingYen,
			lines: packaging.map((part, index) =>
				line(`packaging-${index}`, part.name, part.costYen, quantityDetail(part)),
			),
		},
		item: {
			yen: itemYen,
			lines: [
				...printingLines(input),
				...parts.map((part, index) =>
					line(`part-${index}`, part.name, part.costYen, quantityDetail(part)),
				),
			],
		},
		leftYen: listing.leftYen,
		gaps: listing.gaps,
		split,
	}
}
