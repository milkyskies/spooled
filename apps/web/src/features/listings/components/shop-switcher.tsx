import { Link } from "@tanstack/react-router"
import { statusLabels } from "@/features/listings/listing-wording"
import { cn } from "@/lib/utils"
import type { Listing } from "@/models/listing"

export type ListingPlace = "page" | "panel"

interface ShopSwitcherProps {
	listings: ReadonlyArray<Listing>
	currentId: string
	place: ListingPlace
}

interface ShopLabelProps {
	listing: Listing
}

const shopClass =
	"-mt-px -ml-px flex min-h-12 flex-1 basis-26 flex-col items-center justify-center border border-input px-2 py-1 text-center first:rounded-l-md last:rounded-r-md hover:bg-muted"

const currentClass = "relative z-10 border-foreground bg-selected text-selected-foreground"

function ShopLabel(props: ShopLabelProps) {
	return (
		<>
			<span className="text-sm font-medium">{props.listing.shopName}</span>
			<span className="text-xs">{statusLabels[props.listing.status]}</span>
		</>
	)
}

export function ShopSwitcher(props: ShopSwitcherProps) {
	return (
		<nav aria-label="Shops of this product" className="flex flex-wrap pt-px pl-px">
			{props.listings.map((listing) => {
				const current = listing.id === props.currentId
				const className = cn(shopClass, current && currentClass)
				const ariaCurrent = current ? "page" : undefined

				if (props.place === "panel") {
					return (
						<Link
							key={listing.id}
							from="/listings/"
							to="/listings"
							search={(search) => ({ ...search, selected: listing.id })}
							replace
							resetScroll={false}
							className={className}
							aria-current={ariaCurrent}
						>
							<ShopLabel listing={listing} />
						</Link>
					)
				}

				return (
					<Link
						key={listing.id}
						to="/listings/$id"
						params={{ id: listing.id }}
						replace
						resetScroll={false}
						className={className}
						aria-current={ariaCurrent}
					>
						<ShopLabel listing={listing} />
					</Link>
				)
			})}
		</nav>
	)
}
