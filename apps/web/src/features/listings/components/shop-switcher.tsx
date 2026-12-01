import { Link } from "@tanstack/react-router"
import { statusLabels } from "@/features/listings/listing-wording"
import type { Listing } from "@/models/listing"

interface ShopSwitcherProps {
	listings: ReadonlyArray<Listing>
}

export function ShopSwitcher(props: ShopSwitcherProps) {
	return (
		<nav aria-label="Shops of this product" className="flex flex-wrap pt-px pl-px">
			{props.listings.map((listing) => (
				<Link
					key={listing.id}
					to="/listings/$id"
					params={{ id: listing.id }}
					replace
					resetScroll={false}
					className="-mt-px -ml-px flex min-h-12 flex-1 basis-26 flex-col items-center justify-center border border-input px-2 py-1 text-center first:rounded-l-md last:rounded-r-md hover:bg-muted"
					activeProps={{
						className: "relative z-10 border-foreground! bg-selected! text-selected-foreground!",
						"aria-current": "page",
					}}
				>
					<span className="text-sm font-medium">{listing.shopName}</span>
					<span className="text-xs">{statusLabels[listing.status]}</span>
				</Link>
			))}
		</nav>
	)
}
