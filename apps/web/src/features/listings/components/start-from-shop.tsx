import { problemText } from "@/features/shared/problem-text"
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
		<div className="mx-3 mb-3 flex flex-col gap-2 rounded-md bg-muted p-3">
			<p className="type-heading">Nothing written yet</p>
			{originals.length === 0 ? (
				<p className="text-sm text-muted-foreground">
					Write the texts below, or Claude writes them through MCP.
				</p>
			) : (
				<>
					<p className="text-sm text-muted-foreground">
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
					{problemText("The listing was not copied", copy.error)}
				</p>
			)}
		</div>
	)
}
