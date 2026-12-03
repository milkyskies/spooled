import { Schema } from "effect"
import { ListingId } from "./listing"
import { ListingImageId } from "./listing-image"

export class ListingImageNotFound extends Schema.TaggedError<ListingImageNotFound>()(
	"ListingImageNotFound",
	{
		listingId: ListingId,
		imageId: ListingImageId,
	},
) {
	readonly category = "missing"
	readonly retry = "after-fix"

	override get message() {
		return `The listing "${this.listingId}" has no image with the id "${this.imageId}".`
	}
}
