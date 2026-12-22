import { useListingFile } from "@/features/listings/use-listing-file"
import { cn } from "@/lib/utils"
import type { ListingImage } from "@/models/listing"

interface ImagePlaceProps {
	listingId: string
	image: ListingImage
	className?: string
	// Given, a tap on a made picture calls it.
	onOpen?: () => void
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
				"relative flex aspect-square shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted",
				props.className,
			)}
		>
			{file.url && (
				<img
					src={file.url}
					alt={props.image.job}
					className="absolute inset-0 size-full object-contain"
				/>
			)}
			{props.onOpen && props.image.file && (
				<button
					type="button"
					onClick={props.onOpen}
					className="absolute inset-0 outline-none focus-visible:ring-2 focus-visible:ring-ring"
				>
					<span className="sr-only">Open {props.image.job} full screen</span>
				</button>
			)}
			{!props.image.file && (
				<p className="p-2 text-center text-sm text-muted-foreground">Not made yet</p>
			)}
			{file.failed && (
				<p role="alert" className="relative tile p-1 text-xs">
					Did not load
				</p>
			)}
		</div>
	)
}
