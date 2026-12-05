import { useSuspenseQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { ChevronLeft, ExternalLink, Maximize2 } from "lucide-react"
import { WrittenBy } from "@/features/assistants/components/written-by"
import { Competitors } from "@/features/listings/components/competitors"
import { ListingFields } from "@/features/listings/components/listing-fields"
import { ListingImages } from "@/features/listings/components/listing-images"
import { ListingStatusPicker } from "@/features/listings/components/listing-status-picker"
import { OlderText } from "@/features/listings/components/older-text"
import { type ListingPlace, ShopSwitcher } from "@/features/listings/components/shop-switcher"
import { StartFromShop } from "@/features/listings/components/start-from-shop"
import { DetailPanel } from "@/features/shared/components/detail-panel"
import { PanelBoundary } from "@/features/shared/components/panel-boundary"
import { buttonVariants } from "@/features/shared/ui/button"
import { formatDateOf, japanClock } from "@/lib/format"
import type { Listing } from "@/models/listing"
import { getListingsQueryOptions } from "@/services/api/listing/get-listings-query-options"

interface ListingPageProps {
	id: string
}

interface ListingPanelProps {
	id: string
	onClose: () => void
}

interface ListingProps {
	listing: Listing
}

interface ListingBodyProps {
	listing: Listing
	shops: ReadonlyArray<Listing>
	place: ListingPlace
}

const linkClass =
	"flex min-h-11 items-center gap-1 text-sm font-medium underline underline-offset-4"

const useListing = (id: string) => {
	const { data: listings } = useSuspenseQuery(getListingsQueryOptions())
	const listing = listings.find((entry) => entry.id === id)
	const shops =
		listing === undefined ? [] : listings.filter((entry) => entry.productId === listing.productId)

	return { listing, shops }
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

function ProductFacts(props: ListingProps) {
	const { listing } = props

	return (
		<>
			{listing.productVariant && <p className="text-sm">{listing.productVariant}</p>}
			<p className="text-xs text-muted-foreground">
				{listing.productSku} · updated{" "}
				<time dateTime={listing.updatedAt.toISOString()}>
					{formatDateOf(listing.updatedAt)} {japanClock(listing.updatedAt)}
				</time>
			</p>
		</>
	)
}

function ListingBody(props: ListingBodyProps) {
	const { listing } = props
	const others = props.shops.filter((entry) => entry.id !== listing.id)

	return (
		<div className="@container flex flex-col gap-3">
			<WrittenBy kind="listing" reference={listing.id} />
			<ShopSwitcher listings={props.shops} currentId={listing.id} place={props.place} />
			{/* The key drops a text being edited when another shop is chosen, so it cannot be saved to the wrong one. */}
			<div
				key={listing.id}
				className="grid items-start gap-6 @3xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]"
			>
				<article className="flex min-w-0 flex-col tile">
					<div className="flex flex-wrap items-center justify-between gap-x-3 px-3 pt-2 pb-1">
						<h2 className="type-title">{listing.shopName}</h2>
						<div className="flex flex-wrap gap-x-4">
							<Link to="/products" search={{ product: listing.productId }} className={linkClass}>
								Product
							</Link>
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

// One listing on its own page, for a direct link and for a phone, where the list leaves no room beside it.
export function ListingPage(props: ListingPageProps) {
	const { listing, shops } = useListing(props.id)

	if (!listing) {
		return (
			<div className="flex flex-col gap-2">
				<BackToListings />
				<p className="text-sm">This listing does not exist.</p>
			</div>
		)
	}

	return (
		<div className="flex flex-col gap-3">
			<BackToListings />
			<div lang="ja" className="[line-break:strict] [word-break:auto-phrase] wrap-anywhere">
				<h1 className="type-large">{listing.productName}</h1>
				<ProductFacts listing={listing} />
			</div>
			<ListingBody listing={listing} shops={shops} place="page" />
		</div>
	)
}

// The chosen row of the Listings table, beside it, with every text and image editable in place.
export function ListingPanel(props: ListingPanelProps) {
	const { listing, shops } = useListing(props.id)

	if (!listing) {
		return (
			<DetailPanel label="Listing" title="Not found" onClose={props.onClose}>
				<p className="p-3 text-sm">This listing does not exist.</p>
			</DetailPanel>
		)
	}

	return (
		<DetailPanel
			label={listing.productName}
			title={
				<div lang="ja" className="[line-break:strict] [word-break:auto-phrase] wrap-anywhere">
					<h2 className="type-title">{listing.productName}</h2>
					<ProductFacts listing={listing} />
				</div>
			}
			actions={
				<Link
					to="/listings/$id"
					params={{ id: listing.id }}
					aria-label="Open the full page"
					title="Open the full page"
					className={buttonVariants({ variant: "ghost", size: "icon-lg" })}
				>
					<Maximize2 aria-hidden />
				</Link>
			}
			onClose={props.onClose}
		>
			<div className="p-3">
				<ListingBody listing={listing} shops={shops} place="panel" />
			</div>
		</DetailPanel>
	)
}
