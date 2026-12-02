import { useSuspenseQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { ChevronLeft, ExternalLink } from "lucide-react"
import { WrittenBy } from "@/features/assistants/components/written-by"
import { Competitors } from "@/features/listings/components/competitors"
import { ListingFields } from "@/features/listings/components/listing-fields"
import { ListingImages } from "@/features/listings/components/listing-images"
import { ListingStatusPicker } from "@/features/listings/components/listing-status-picker"
import { OlderText } from "@/features/listings/components/older-text"
import { ShopSwitcher } from "@/features/listings/components/shop-switcher"
import { StartFromShop } from "@/features/listings/components/start-from-shop"
import { PanelBoundary } from "@/features/shared/components/panel-boundary"
import { getListingsQueryOptions } from "@/services/api/listing/get-listings-query-options"

interface ListingSheetProps {
	id: string
}

function BackToListings() {
	return (
		<Link
			to="/listings"
			className="-ml-1 flex min-h-11 w-fit items-center gap-1 pr-2 text-sm font-medium hover:underline"
		>
			<ChevronLeft aria-hidden className="size-5" />
			All listings
		</Link>
	)
}

export function ListingSheet(props: ListingSheetProps) {
	const { data: listings } = useSuspenseQuery(getListingsQueryOptions())
	const listing = listings.find((entry) => entry.id === props.id)

	if (!listing) {
		return (
			<div className="flex flex-col gap-2">
				<BackToListings />
				<p className="text-sm">This listing does not exist.</p>
			</div>
		)
	}

	const shops = listings.filter((entry) => entry.productId === listing.productId)
	const others = shops.filter((entry) => entry.id !== listing.id)

	return (
		<div className="flex flex-col gap-3">
			<BackToListings />
			<div lang="ja" className="[line-break:strict] [word-break:auto-phrase] wrap-anywhere">
				<h1 className="type-large">{listing.productName}</h1>
				{listing.productVariant && <p className="text-sm">{listing.productVariant}</p>}
			</div>
			<WrittenBy kind="listing" reference={listing.id} />
			<ShopSwitcher listings={shops} />
			{/* The key drops a text being edited when another shop is chosen, so it cannot be saved to the wrong one. */}
			<div
				key={listing.id}
				className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]"
			>
				<article className="flex min-w-0 flex-col tile">
					<div className="flex flex-wrap items-center justify-between gap-x-3 px-3 pt-2 pb-1">
						<h2 className="type-title">{listing.shopName}</h2>
						<div className="flex flex-wrap gap-x-4">
							<Link
								to="/designs/$slug"
								params={{ slug: listing.designSlug }}
								className="flex min-h-11 items-center text-sm font-medium underline underline-offset-4"
							>
								Design
							</Link>
							{listing.url && (
								<a
									href={listing.url}
									target="_blank"
									rel="noreferrer"
									className="flex min-h-11 items-center gap-1 text-sm font-medium underline underline-offset-4"
								>
									Open in the shop
									<ExternalLink aria-hidden className="size-4" />
								</a>
							)}
						</div>
					</div>
					<ListingStatusPicker listing={listing} />
					{listing.outOfDateFields.length > 0 && <OlderText listing={listing} />}
					{listing.isEmpty && <StartFromShop listing={listing} others={others} />}
					<ListingFields listing={listing} />
				</article>
				<div className="flex min-w-0 flex-col gap-6">
					<ListingImages listing={listing} others={others} />
					<PanelBoundary>
						<Competitors listing={listing} />
					</PanelBoundary>
				</div>
			</div>
		</div>
	)
}
