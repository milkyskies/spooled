import { Button } from "@/features/shared/ui/button"
import type { Listing } from "@/models/listing"
import { useCopyListing } from "@/services/api/listing/use-copy-listing"

interface StartFromShopProps {
	listing: Listing
	others: ReadonlyArray<Listing>
}

// Only an empty listing offers this, because copying replaces every text and image.
export function StartFromShop(props: StartFromShopProps) {
	const copy = useCopyListing()
	const originals = props.others.filter((other) => !other.isEmpty)

	return (
		<div className="mx-3 mb-3 flex flex-col gap-2 border-2 border-dashed border-ticket-foreground/30 p-3">
			<p className="font-heading text-xl font-bold leading-tight">Nothing written yet</p>
			{originals.length === 0 ? (
				<p className="text-sm text-ticket-foreground/70">
					Write the texts below, or Claude writes them through MCP.
				</p>
			) : (
				<>
					<p className="text-sm text-ticket-foreground/70">
						Start with the texts, tags and images of another shop, or write the texts below.
					</p>
					<div className="flex flex-wrap gap-2">
						{originals.map((original) => (
							<Button
								key={original.id}
								variant="outline"
								className="flex-1"
								disabled={copy.isPending}
								onClick={() =>
									copy.mutate({ listingId: props.listing.id, fromListingId: original.id })
								}
							>
								Copy from {original.shopName}
							</Button>
						))}
					</div>
				</>
			)}
			{copy.isError && (
				<p role="alert" className="text-sm font-medium text-late">
					The listing was not copied. Try again.
				</p>
			)}
		</div>
	)
}
