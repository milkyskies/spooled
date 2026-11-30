import { useState } from "react"
import { ImageForm, type ImageValues } from "@/features/listings/components/image-form"
import { ImagePlace } from "@/features/listings/components/image-place"
import { Button } from "@/features/shared/ui/button"
import type { Listing, ListingImage } from "@/models/listing"
import { useAddListingImage } from "@/services/api/listing/use-add-listing-image"

interface AddImageProps {
	listing: Listing
	others: ReadonlyArray<Listing>
}

interface Reusable {
	readonly listing: Listing
	readonly image: ListingImage
	readonly fileId: string
}

// The stored pictures of the product that this listing does not show yet, each once.
const reusableImages = (
	listing: Listing,
	others: ReadonlyArray<Listing>,
): ReadonlyArray<Reusable> => {
	const shown = new Set(listing.images.map((image) => image.file?.id))
	const found = others.flatMap((other) =>
		other.images.flatMap((image) =>
			image.file && !shown.has(image.file.id)
				? [{ listing: other, image, fileId: image.file.id }]
				: [],
		),
	)

	return [...new Map(found.map((entry) => [entry.fileId, entry])).values()]
}

const start: ImageValues = { job: "", kind: "photo", note: null }

export function AddImage(props: AddImageProps) {
	const [open, setOpen] = useState(false)
	const add = useAddListingImage()
	const reusable = reusableImages(props.listing, props.others)

	const addImage = (image: ImageValues & { readonly fileId?: string }) =>
		add.mutate({ listingId: props.listing.id, image }, { onSuccess: () => setOpen(false) })

	if (!open) {
		return (
			<div className="border-t border-dashed border-ticket-foreground/25 p-3">
				<Button variant="outline" className="w-full" onClick={() => setOpen(true)}>
					Add an image
				</Button>
			</div>
		)
	}

	return (
		<div className="flex flex-col gap-4 border-t border-dashed border-ticket-foreground/25 p-3">
			<ImageForm
				start={start}
				submitLabel={add.isPending ? "Adding" : "Add"}
				busy={add.isPending}
				problem={add.isError ? "The image was not added. Try again." : undefined}
				onSubmit={addImage}
				onCancel={() => setOpen(false)}
			/>
			{reusable.length > 0 && (
				<div className="flex flex-col gap-2">
					<p className="text-sm">Or take one from this product's other shops</p>
					<ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
						{reusable.map((entry) => (
							<li key={entry.fileId}>
								<Button
									variant="ghost"
									className="h-auto w-full flex-col items-stretch gap-1 p-1 text-left whitespace-normal"
									disabled={add.isPending}
									onClick={() =>
										addImage({
											job: entry.image.job,
											kind: entry.image.kind,
											note: entry.image.note ?? null,
											fileId: entry.fileId,
										})
									}
								>
									<ImagePlace listingId={entry.listing.id} image={entry.image} className="w-full" />
									<span className="text-xs wrap-anywhere">
										{entry.image.job}, {entry.listing.shopName}
									</span>
								</Button>
							</li>
						))}
					</ul>
				</div>
			)}
		</div>
	)
}
