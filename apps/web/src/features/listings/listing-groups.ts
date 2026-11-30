import type { Listing } from "@/models/listing"

export interface ProductListings {
	readonly productId: string
	readonly name: string
	readonly variant: string | undefined
	readonly sku: string
	readonly listings: ReadonlyArray<Listing>
}

const statusOrder = { live: 0, draft: 1, paused: 2, ended: 3 } as const

const byStatus = (left: Listing, right: Listing) =>
	statusOrder[left.status] - statusOrder[right.status]

// A product with nothing but ended listings comes last.
export const groupByProduct = (listings: ReadonlyArray<Listing>): ReadonlyArray<ProductListings> =>
	[...new Set(listings.map((listing) => listing.productId))]
		.map((productId) => {
			const found = listings.filter((listing) => listing.productId === productId)

			return {
				productId,
				name: found[0]?.productName ?? "",
				variant: found[0]?.productVariant,
				sku: found[0]?.productSku ?? "",
				listings: found.toSorted(byStatus),
			}
		})
		.toSorted(
			(left, right) =>
				Number(left.listings.every((listing) => listing.status === "ended")) -
					Number(right.listings.every((listing) => listing.status === "ended")) ||
				left.name.localeCompare(right.name, "ja"),
		)
