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

interface ProductTicketProps {
	product: ProductListings
}

interface ListingRowProps {
	listing: Listing
}

function NoListings() {
	return (
		<div className="flex min-h-44 flex-col items-center justify-center gap-2 border-2 border-dashed border-muted-foreground/40 px-4 py-6 text-center">
			<p className="font-heading text-2xl font-bold">No listings yet</p>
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
		<li className="border-t border-dashed border-ticket-foreground/25">
			<Link
				to="/listings/$id"
				params={{ id: listing.id }}
				className="flex min-h-14 items-center gap-3 px-3 py-2 hover:bg-muted/50"
			>
				<span className="min-w-0 flex-1">
					<span className="flex flex-wrap items-baseline gap-x-3">
						<span className="font-heading text-xl font-semibold leading-tight">
							{listing.shopName}
						</span>
						<span
							className={cn(
								"text-sm",
								listing.status === "live" ? "font-semibold text-live" : "text-ticket-foreground/70",
							)}
						>
							{statusLabels[listing.status]}
						</span>
					</span>
					<span className="block text-sm text-ticket-foreground/70">{imagesWording(listing)}</span>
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
				<ChevronRight aria-hidden className="size-5 shrink-0 text-ticket-foreground/70" />
			</Link>
		</li>
	)
}

function ProductTicket(props: ProductTicketProps) {
	return (
		<li className="flex min-w-0 flex-col bg-ticket text-ticket-foreground shadow-[0_1px_0_rgb(0_0_0/0.15),0_6px_14px_-8px_rgb(0_0_0/0.45)]">
			<div className="px-3 pt-3 pb-2">
				<h3
					lang="ja"
					className="font-heading text-2xl font-bold leading-tight [line-break:strict] [word-break:auto-phrase] wrap-anywhere"
				>
					{props.product.name}
				</h3>
				{props.product.variant && (
					<p lang="ja" className="text-sm wrap-anywhere">
						{props.product.variant}
					</p>
				)}
				<p className="text-xs text-ticket-foreground/70 wrap-anywhere">{props.product.sku}</p>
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
					<ProductTicket key={product.productId} product={product} />
				))}
			</ul>
		</Panel>
	)
}
