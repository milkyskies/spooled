import { formatYen } from "@/lib/format"
import type {
	CostEstimate,
	DesignCosts,
	ListingCost,
	ListingGap,
	ListingPlatform,
	ListingStatus,
	PrintPurpose,
	ProductCosts,
} from "@/models/design-costs"

export type FilamentName = (filamentKey: string) => string

export interface Wording {
	readonly value: string
	readonly note: string | undefined
}

const unknown = "Unknown"
const electricityNote = "Electricity left out, minutes missing"

export const platformLabels: Record<ListingPlatform, string> = {
	minne: "minne",
	creema: "Creema",
	base: "BASE",
	mercari: "Mercari",
	mercari_shops: "Mercari Shops",
	booth: "BOOTH",
	etsy: "Etsy",
	other: "Other",
}

export const listingStatusLabels: Record<ListingStatus, string> = {
	draft: "draft",
	live: "live",
	paused: "paused",
	ended: "ended",
}

export const purposeLabels: Record<PrintPurpose, string> = {
	stock: "For stock",
	personal: "For myself",
	gift: "Gifts",
	test: "Tests",
}

const listingGapReasons: Record<ListingGap, string> = {
	fee_rule: "no fee recorded",
	packaging: "no packaging recorded",
	unit_cost: "unit cost unknown",
}

const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

const yenRange = (amounts: ReadonlyArray<number>) => {
	const lowest = Math.min(...amounts)
	const highest = Math.max(...amounts)

	if (lowest === highest) return formatYen(lowest)

	return `${formatYen(lowest)}–${formatYen(highest)}`
}

export const unknownReason = (estimate: CostEstimate, filamentName: FilamentName) => {
	const reasons = estimate.gaps.map((gap) => {
		switch (gap) {
			case "no_plates":
				return "no plates yet"
			case "no_filaments":
				return "no grams yet"
			case "filament_never_bought":
				return `${estimate.neverBought.map(filamentName).join(", ")} never bought`
			default: {
				const exhaustive: never = gap

				return exhaustive
			}
		}
	})

	return sentence(reasons.join("; "))
}

export const estimateWording = (estimate: CostEstimate, filamentName: FilamentName): Wording => {
	if (estimate.costYen === undefined) {
		return { value: unknown, note: unknownReason(estimate, filamentName) }
	}

	return {
		value: formatYen(estimate.costYen),
		note: estimate.electricityIncluded ? undefined : electricityNote,
	}
}

const eachWording = (
	products: ReadonlyArray<ProductCosts>,
	filamentName: FilamentName,
): Wording => {
	const known = products.flatMap((product) => product.estimatedUnitCost.costYen ?? [])
	const firstUnknown = products.find((product) => product.estimatedUnitCost.costYen === undefined)

	if (known.length === 0) {
		return {
			value: unknown,
			note: firstUnknown && unknownReason(firstUnknown.estimatedUnitCost, filamentName),
		}
	}

	const notes = [
		firstUnknown && `${products.length - known.length} of ${products.length} products unknown`,
		products.some(
			(product) =>
				product.estimatedUnitCost.costYen !== undefined &&
				!product.estimatedUnitCost.electricityIncluded,
		) && electricityNote,
	].filter((note) => typeof note === "string")

	return { value: `${yenRange(known)} each`, note: notes.join(". ") || undefined }
}

export const designEstimate = (costs: DesignCosts, filamentName: FilamentName): Wording => {
	if (costs.activeProducts.length > 0) return eachWording(costs.activeProducts, filamentName)

	const once = estimateWording(costs.allPlatesOnce, filamentName)

	if (costs.allPlatesOnce.costYen === undefined || costs.plates.length < 2) return once

	return { ...once, value: `${once.value} for ${costs.plates.length} plates` }
}

export const spentWording = (costs: DesignCosts): Wording => {
	if (costs.printCount === 0) return { value: "Not printed yet", note: undefined }

	if (costs.spentYen === undefined) return { value: unknown, note: "No grams or minutes recorded" }

	if (costs.printsMissingRecords === 0) return { value: formatYen(costs.spentYen), note: undefined }

	const missing = costs.printsMissingRecords

	return {
		value: `At least ${formatYen(costs.spentYen)}`,
		note: `${missing} of ${costs.printCount} prints ${missing === 1 ? "misses" : "miss"} grams or minutes`,
	}
}

export const priceWording = (products: ReadonlyArray<ProductCosts>) => {
	const listings = products.flatMap((product) => product.listings)
	const live = listings.filter((listing) => listing.status === "live")
	const waiting = listings.filter(
		(listing) => listing.status === "draft" || listing.status === "paused",
	)

	if (live.length > 0) return yenRange(live.map((listing) => listing.priceYen))
	if (waiting.length === 0) return "Not listed"

	return `${yenRange(waiting.map((listing) => listing.priceYen))}, not live`
}

export const listingGapWording = (listing: ListingCost) =>
	sentence(listing.gaps.map((gap) => listingGapReasons[gap]).join("; "))

export const yenOrUnknown = (amount: number | undefined) =>
	amount === undefined ? unknown : formatYen(amount)
