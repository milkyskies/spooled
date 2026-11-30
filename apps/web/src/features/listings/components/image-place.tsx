import { useListingFile } from "@/features/listings/use-listing-file"
import { cn } from "@/lib/utils"
import type { ListingImage } from "@/models/listing"

interface ImagePlaceProps {
	listingId: string
	image: ListingImage
	className?: string
}

const pegHoles = {
	backgroundImage:
		"radial-gradient(circle at center, color-mix(in oklch, var(--rail) 65%, transparent) 0 2px, transparent 2.5px)",
	backgroundSize: "20px 20px",
	backgroundPosition: "center",
}

export function ImagePlace(props: ImagePlaceProps) {
	const file = useListingFile(
		props.image.file && {
			listingId: props.listingId,
			imageId: props.image.id,
			fileId: props.image.file.id,
		},
	)

	return (
		<div
			className={cn(
				"relative flex aspect-square shrink-0 items-center justify-center overflow-hidden bg-muted",
				props.className,
			)}
			style={pegHoles}
		>
			{file.url && (
				<img
					src={file.url}
					alt={props.image.job}
					className="absolute inset-0 size-full object-contain"
				/>
			)}
			{!props.image.file && (
				<p className="m-2 border-2 border-dashed border-rail bg-muted px-1 py-2 text-center font-heading text-base font-semibold leading-tight text-muted-foreground">
					Not made yet
				</p>
			)}
			{file.failed && (
				<p role="alert" className="bg-ticket p-1 text-xs text-ticket-foreground">
					Did not load
				</p>
			)}
		</div>
	)
}
