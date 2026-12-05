import type { ProductsSearch } from "@/features/products/products-search"
import type { Design } from "@/models/design"
import type { DesignCosts, ListingCost, ProductCosts } from "@/models/design-costs"
import type { Product } from "@/models/product"

export interface ProductRow {
	readonly product: Product
	readonly design: Design | undefined
	readonly stock: number | undefined
	readonly costs: ProductCosts | undefined
}

export interface CostEach {
	readonly yen: number
	readonly estimated: boolean
}

export const productRows = (
	products: ReadonlyArray<Product>,
	designs: ReadonlyArray<Design>,
	costs: ReadonlyArray<DesignCosts>,
	stock: ReadonlyMap<string, number>,
): ReadonlyArray<ProductRow> => {
	const costsById = new Map(
		costs.flatMap((design) => design.products).map((entry) => [entry.productId, entry]),
	)

	return products
		.map((product) => ({
			product,
			design: designs.find((design) => design.id === product.designId),
			stock: stock.get(product.id),
			costs: costsById.get(product.id),
		}))
		.toSorted(
			(left, right) =>
				Number(left.product.status === "retired") - Number(right.product.status === "retired") ||
				left.product.title.localeCompare(right.product.title, "ja"),
		)
}

// The actual cost over the items finished so far, or the estimate before any is finished.
export const costEach = (costs: ProductCosts | undefined): CostEach | undefined => {
	if (!costs) return undefined
	if (costs.actualUnitCostYen !== undefined)
		return { yen: costs.actualUnitCostYen, estimated: false }
	if (costs.estimatedUnitCost.costYen !== undefined) {
		return { yen: costs.estimatedUnitCost.costYen, estimated: true }
	}

	return undefined
}

const statusOrder = { live: 0, draft: 1, paused: 2, ended: 3 } as const

// Live listings first, so the price a buyer sees now leads.
export const shownListings = (costs: ProductCosts | undefined): ReadonlyArray<ListingCost> =>
	(costs?.listings ?? []).toSorted(
		(left, right) => statusOrder[left.status] - statusOrder[right.status],
	)

// The lowest price a buyer can pay now, or of a listing still waiting when none is live.
export const lowestPrice = (costs: ProductCosts | undefined) => {
	const listings = costs?.listings ?? []
	const live = listings.filter((listing) => listing.status === "live")
	const shown = live.length > 0 ? live : listings.filter((listing) => listing.status !== "ended")

	if (shown.length === 0) return undefined

	return { yen: Math.min(...shown.map((listing) => listing.priceYen)), live: live.length > 0 }
}

export const belowTarget = (row: ProductRow) =>
	row.product.stockTarget !== undefined && (row.stock ?? 0) < row.product.stockTarget

const matchesText = (row: ProductRow, find: string) => {
	const words = find.toLowerCase().split(/\s+/u).filter(Boolean)
	const text = [row.product.name, row.product.variant, row.product.sku, row.design?.name]
		.filter((part) => part !== undefined)
		.join(" ")
		.toLowerCase()

	return words.every((word) => text.includes(word))
}

export const filterRows = (rows: ReadonlyArray<ProductRow>, search: ProductsSearch) =>
	rows.filter(
		(row) =>
			(search.status === "all" || row.product.status === (search.status ?? "active")) &&
			(search.shop === undefined ||
				(row.costs?.listings ?? []).some((listing) => listing.platformKey === search.shop)) &&
			(search.find === undefined || matchesText(row, search.find)),
	)
