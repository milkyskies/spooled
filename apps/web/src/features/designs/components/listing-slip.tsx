import { Link } from "@tanstack/react-router"
import { ChevronRight } from "lucide-react"
import { CostLine } from "@/features/designs/components/cost-line"
import {
	listingGapWording,
	listingStatusLabels,
	platformLabels,
	yenOrUnknown,
} from "@/features/designs/cost-wording"
import { formatYen } from "@/lib/format"
import type { ListingCost } from "@/models/design-costs"

interface ListingSlipProps {
	listing: ListingCost
}

const taken = (amount: number | undefined) =>
	amount === undefined ? yenOrUnknown(amount) : `−${formatYen(amount)}`

export function ListingSlip(props: ListingSlipProps) {
	const listing = props.listing

	return (
		<li className="min-w-0 border-l pl-3">
			<h4>
				<Link
					to="/listings/$id"
					params={{ id: listing.listingId }}
					className="flex min-h-11 items-center gap-3 hover:underline"
				>
					<span className="type-heading">{platformLabels[listing.platformKey]}</span>
					<span className="ml-auto text-xs text-muted-foreground">
						{listingStatusLabels[listing.status]}
					</span>
					<ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground" />
				</Link>
			</h4>
			<dl>
				<CostLine label="Price" value={formatYen(listing.priceYen)} />
				<CostLine label="Platform fee" value={taken(listing.feeYen)} />
				<CostLine label="Packaging" value={taken(listing.packagingYen)} />
				<CostLine
					label={listing.unitCostBasis ? `Unit cost, ${listing.unitCostBasis}` : "Unit cost"}
					value={taken(listing.unitCostYen)}
				/>
				<CostLine
					label="Left"
					value={yenOrUnknown(listing.leftYen)}
					note={listing.gaps.length > 0 ? listingGapWording(listing) : undefined}
					strong
				/>
			</dl>
		</li>
	)
}
