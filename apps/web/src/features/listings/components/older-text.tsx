import { outOfDateWording } from "@/features/listings/listing-wording"
import { problemText } from "@/features/shared/problem-text"
import { Button } from "@/features/shared/ui/button"
import type { Listing } from "@/models/listing"
import { useMarkListingUpdated } from "@/services/api/listing/use-mark-listing-updated"

interface OlderTextProps {
	listing: Listing
}

export function OlderText(props: OlderTextProps) {
	const mark = useMarkListingUpdated()
	const listing = props.listing

	return (
		<div className="mx-3 mb-3 flex flex-col gap-2 border-l-4 border-late pl-3">
			<p className="text-sm font-medium text-late">
				{listing.shopName} still shows the older {outOfDateWording(listing)}. Copy the new text into
				the shop, then mark it here.
			</p>
			<Button
				variant="outline"
				className="h-auto min-h-11 whitespace-normal"
				disabled={mark.isPending}
				onClick={() => mark.mutate({ listingId: listing.id })}
			>
				{mark.isPending ? "Marking" : `${listing.shopName} is updated`}
			</Button>
			{mark.isError && (
				<p role="alert" className="text-sm font-medium text-late">
					{problemText("The listing was not marked", mark.error)}
				</p>
			)}
		</div>
	)
}
