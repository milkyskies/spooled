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
		<li className="min-w-0 border-l-[6px] border-rail pl-3">
			<div className="flex items-baseline justify-between gap-3">
				<h4 className="font-heading text-xl font-semibold leading-tight">
					{platformLabels[listing.platformKey]}
				</h4>
				<p className="text-xs text-ticket-foreground/70">{listingStatusLabels[listing.status]}</p>
			</div>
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
