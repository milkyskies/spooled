import { useSuspenseQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { ChevronLeft, ExternalLink, Maximize2, X } from "lucide-react"
import type { ReactNode } from "react"
import { WrittenBy } from "@/features/assistants/components/written-by"
import { Competitors } from "@/features/listings/components/competitors"
import { ListingFields } from "@/features/listings/components/listing-fields"
import { ListingImages } from "@/features/listings/components/listing-images"
import { ListingStatusPicker } from "@/features/listings/components/listing-status-picker"
import { OlderText } from "@/features/listings/components/older-text"
import { type ListingPlace, ShopSwitcher } from "@/features/listings/components/shop-switcher"
import { StartFromShop } from "@/features/listings/components/start-from-shop"
import { PanelBoundary } from "@/features/shared/components/panel-boundary"
import { formatDateOf, japanClock } from "@/lib/format"
import type { Listing } from "@/models/listing"
import { getListingsQueryOptions } from "@/services/api/listing/get-listings-query-options"

interface ListingDetailProps {
	id: string
	place: ListingPlace
}

interface ListingHeadProps {
	listing: Listing
	place: ListingPlace
}

interface PanelActionsProps {
	id: string
}

interface MissingProps {
	place: ListingPlace
	children: ReactNode
}

const linkClass =
	"flex min-h-11 items-center gap-1 text-sm font-medium underline underline-offset-4"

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

function PanelActions(props: PanelActionsProps) {
	return (
		<div className="flex shrink-0 items-center gap-1">
			<Link
				to="/listings/$id"
				params={{ id: props.id }}
				className="flex size-9 items-center justify-center rounded-md hover:bg-muted"
				title="Open on its own page"
			>
				<Maximize2 aria-hidden className="size-4" />
				<span className="sr-only">Open on its own page</span>
			</Link>
			<Link
				to="/listings"
				search={({ selected: _closed, ...search }) => search}
				replace
				resetScroll={false}
				className="flex size-9 items-center justify-center rounded-md hover:bg-muted"
				title="Close"
			>
				<X aria-hidden className="size-4" />
				<span className="sr-only">Close</span>
			</Link>
		</div>
	)
}

function ListingHead(props: ListingHeadProps) {
	const { listing } = props
	const Heading = props.place === "page" ? "h1" : "h2"

	return (
		<div className="flex items-start justify-between gap-3">
			<div lang="ja" className="min-w-0 [line-break:strict] [word-break:auto-phrase] wrap-anywhere">
				<Heading className="type-large">{listing.productName}</Heading>
				{listing.productVariant && <p className="text-sm">{listing.productVariant}</p>}
				<p className="text-xs text-muted-foreground">
					{listing.productSku} · updated{" "}
					<time dateTime={listing.updatedAt.toISOString()}>
						{formatDateOf(listing.updatedAt)} {japanClock(listing.updatedAt)}
					</time>
				</p>
			</div>
			{props.place === "panel" && <PanelActions id={listing.id} />}
		</div>
	)
}

function Missing(props: MissingProps) {
	return (
		<div className="flex flex-col gap-2">
			{props.place === "page" && <BackToListings />}
			<p className="text-sm">{props.children}</p>
		</div>
	)
}

// One listing with every text, image and competitor, editable in place. The Listings table shows it in a panel beside the rows, and /listings/$id shows it alone.
export function ListingDetail(props: ListingDetailProps) {
	const { data: listings } = useSuspenseQuery(getListingsQueryOptions())
	const listing = listings.find((entry) => entry.id === props.id)

	if (!listing) return <Missing place={props.place}>This listing does not exist.</Missing>

	const shops = listings.filter((entry) => entry.productId === listing.productId)
	const others = shops.filter((entry) => entry.id !== listing.id)

	return (
		<div className="@container flex flex-col gap-3">
			{props.place === "page" && <BackToListings />}
			<ListingHead listing={listing} place={props.place} />
			<WrittenBy kind="listing" reference={listing.id} />
			<ShopSwitcher listings={shops} currentId={listing.id} place={props.place} />
			{/* The key drops a text being edited when another shop is chosen, so it cannot be saved to the wrong one. */}
			<div
				key={listing.id}
				className="grid items-start gap-6 @3xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]"
			>
				<article className="flex min-w-0 flex-col tile">
					<div className="flex flex-wrap items-center justify-between gap-x-3 px-3 pt-2 pb-1">
						<h2 className="type-title">{listing.shopName}</h2>
						<div className="flex flex-wrap gap-x-4">
							<Link to="/designs/$slug" params={{ slug: listing.designSlug }} className={linkClass}>
								Design
							</Link>
							{listing.url && (
								<a href={listing.url} target="_blank" rel="noreferrer" className={linkClass}>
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
