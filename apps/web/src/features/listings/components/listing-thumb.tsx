import { ImageOff } from "lucide-react"
import { useListingFile } from "@/features/listings/use-listing-file"
import { cn } from "@/lib/utils"
import type { Listing } from "@/models/listing"

interface ListingThumbProps {
	listing: Listing
	className?: string
}

export function ListingThumb(props: ListingThumbProps) {
	const first = props.listing.images[0]
	const file = useListingFile(
		first?.file && { listingId: props.listing.id, imageId: first.id, fileId: first.file.id },
	)

	return (
		<div
			className={cn(
				"relative flex aspect-square shrink-0 items-center justify-center overflow-hidden rounded-sm border border-swatch-edge bg-muted text-muted-foreground",
				props.className,
			)}
		>
			{file.url ? (
				<img src={file.url} alt="" className="absolute inset-0 size-full object-cover" />
			) : (
				<ImageOff aria-hidden className="size-4 opacity-50" />
			)}
		</div>
	)
}
