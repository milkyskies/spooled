import { useSuspenseQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { ChevronRight } from "lucide-react"
import { groupByProduct, type ProductListings } from "@/features/listings/listing-groups"
import {
	blockingCount,
	imagesWording,
	outOfDateWording,
	statusLabels,
} from "@/features/listings/listing-wording"
import { Panel } from "@/features/shared/components/panel"
import { cn } from "@/lib/utils"
import type { Listing } from "@/models/listing"
import { getListingsQueryOptions } from "@/services/api/listing/get-listings-query-options"

interface ProductCardProps {
	product: ProductListings
}

interface ListingRowProps {
	listing: Listing
}

function NoListings() {
	return (
		<div className="tile flex min-h-44 flex-col items-center justify-center gap-2 px-4 py-6 text-center">
			<p className="type-title">No listings yet</p>
			<p className="max-w-prose text-sm text-balance text-muted-foreground">
				Claude adds a listing for a product and a shop through MCP. Its texts and images then stand
				here, ready to copy into the shop's form.
			</p>
		</div>
	)
}

function ListingRow(props: ListingRowProps) {
	const listing = props.listing
	const blocking = blockingCount(listing)

	return (
		<li className="border-t">
			<Link
				to="/listings/$id"
				params={{ id: listing.id }}
				className="flex min-h-14 items-center gap-3 rounded-md px-3 py-2 hover:bg-muted"
			>
				<span className="min-w-0 flex-1">
					<span className="flex flex-wrap items-baseline gap-x-3">
						<span className="type-heading">{listing.shopName}</span>
						<span
							className={cn(
								"text-sm",
								listing.status === "live" ? "font-medium text-live" : "text-muted-foreground",
							)}
						>
							{statusLabels[listing.status]}
						</span>
					</span>
					<span className="block text-sm text-muted-foreground">{imagesWording(listing)}</span>
					{listing.outOfDateFields.length > 0 && (
						<span className="block text-sm font-medium text-late">
							The shop shows an older {outOfDateWording(listing)}
						</span>
					)}
					{blocking > 0 && (
						<span className="block text-sm font-medium text-late">
							{blocking === 1 ? "1 thing to fix" : `${blocking} things to fix`}
						</span>
					)}
				</span>
				<ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground" />
			</Link>
		</li>
	)
}

function ProductCard(props: ProductCardProps) {
	return (
		<li className="flex min-w-0 flex-col tile">
			<div className="px-3 pt-3 pb-2">
				<h3
					lang="ja"
					className="type-title [line-break:strict] [word-break:auto-phrase] wrap-anywhere"
				>
					{props.product.name}
				</h3>
				{props.product.variant && (
					<p lang="ja" className="text-sm wrap-anywhere">
						{props.product.variant}
					</p>
				)}
				<p className="text-xs text-muted-foreground wrap-anywhere">{props.product.sku}</p>
			</div>
			<ul>
				{props.product.listings.map((listing) => (
					<ListingRow key={listing.id} listing={listing} />
				))}
			</ul>
		</li>
	)
}

export function ListingBoard() {
	const { data: listings } = useSuspenseQuery(getListingsQueryOptions())

	if (listings.length === 0) return <NoListings />

	return (
		<Panel title="Listings">
			<ul className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
				{groupByProduct(listings).map((product) => (
					<ProductCard key={product.productId} product={product} />
				))}
			</ul>
		</Panel>
	)
}
