import { Link } from "@tanstack/react-router"
import { statusLabels } from "@/features/listings/listing-wording"
import type { Listing } from "@/models/listing"

interface ShopSwitcherProps {
	listings: ReadonlyArray<Listing>
}

export function ShopSwitcher(props: ShopSwitcherProps) {
	return (
		<nav aria-label="Shops of this product" className="flex flex-wrap border-2 border-foreground">
			{props.listings.map((listing) => (
				<Link
					key={listing.id}
					to="/listings/$id"
					params={{ id: listing.id }}
					replace
					className="flex min-h-12 flex-1 basis-26 flex-col items-center justify-center px-2 py-1 text-center text-foreground hover:bg-muted"
					activeProps={{
						className: "bg-foreground! text-background!",
						"aria-current": "page",
					}}
				>
					<span className="font-heading text-lg font-semibold leading-none">
						{listing.shopName}
					</span>
					<span className="text-xs">{statusLabels[listing.status]}</span>
				</Link>
			))}
		</nav>
	)
}
