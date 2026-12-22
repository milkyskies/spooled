import { imageFileName } from "@/features/shared/picture-file"
import type { Listing } from "@/models/listing"
import { listingsGetListingImageFile } from "@/services/api/_generated/spooled"
import { listingKeys } from "@/services/api/listing/listing-keys"

export interface PictureFile {
	readonly queryKey: ReadonlyArray<unknown>
	readonly load: () => Promise<Blob>
}

// One picture the viewer can show, wherever it comes from.
export interface ViewerPicture {
	readonly key: string
	readonly label: string
	// Where the picture belongs, such as "minne #2".
	readonly tag: string
	readonly fileName: string
	readonly contentType: string
	// The bytes never change for a key, so they are fetched once.
	readonly file: PictureFile
}

export const listingPictures = (listing: Listing): ReadonlyArray<ViewerPicture> =>
	listing.images.flatMap((image, position) =>
		image.file
			? [
					{
						key: image.id,
						label: image.job,
						tag: `${listing.shopName} #${position + 1}`,
						fileName: imageFileName(listing, image),
						contentType: image.file.contentType,
						file: {
							queryKey: listingKeys.file(image.file.id),
							load: () => listingsGetListingImageFile(listing.id, image.id),
						},
					},
				]
			: [],
	)
