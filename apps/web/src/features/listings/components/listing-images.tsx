import { AddImage } from "@/features/listings/components/add-image"
import { FieldFindings } from "@/features/listings/components/field-findings"
import { ImageRow } from "@/features/listings/components/image-row"
import { moved } from "@/features/listings/image-file"
import { countWording, imagesWording } from "@/features/listings/listing-wording"
import { cn } from "@/lib/utils"
import type { Listing } from "@/models/listing"
import { useReorderListingImages } from "@/services/api/listing/use-reorder-listing-images"

interface ListingImagesProps {
	listing: Listing
	others: ReadonlyArray<Listing>
}

export function ListingImages(props: ListingImagesProps) {
	const { listing } = props
	const reorder = useReorderListingImages()
	const limit = listing.rules.imageMax?.limit
	const ids = listing.images.map((image) => image.id)

	const move = (from: number, to: number) =>
		reorder.mutate({ listingId: listing.id, imageIds: moved(ids, from, to) })

	return (
		<section
			aria-label="Images"
			className="flex min-w-0 flex-col bg-ticket text-ticket-foreground shadow-[0_1px_0_rgb(0_0_0/0.15),0_6px_14px_-8px_rgb(0_0_0/0.45)]"
		>
			<header className="flex flex-col gap-1 px-3 py-3">
				<div className="flex flex-wrap items-baseline justify-between gap-x-3">
					<h2 className="font-heading text-2xl font-bold leading-tight">Images</h2>
					<p className="text-sm text-ticket-foreground/70">
						{imagesWording(listing)}
						{limit !== undefined && (
							<span className={cn(listing.counts.images > limit && "font-medium text-late")}>
								{", "}
								{countWording(listing.counts.images, limit, "allowed", "allowed")}
							</span>
						)}
					</p>
				</div>
				<FieldFindings listing={listing} field="images" />
			</header>
			{listing.images.length === 0 && (
				<p className="mx-3 mb-3 flex min-h-32 items-center justify-center border-2 border-dashed border-ticket-foreground/30 p-3 text-center text-sm text-balance text-ticket-foreground/70">
					Add each image the shop's form needs, made or not. The pictures come later.
				</p>
			)}
			<ol>
				{listing.images.map((image, position) => (
					<ImageRow
						key={image.id}
						listing={listing}
						image={image}
						position={position}
						moving={reorder.isPending}
						onMove={(to) => move(position, to)}
					/>
				))}
			</ol>
			{reorder.isError && (
				<p role="alert" className="px-3 pb-3 text-sm font-medium text-late">
					The order did not change. Try again.
				</p>
			)}
			<AddImage listing={listing} others={props.others} />
		</section>
	)
}
