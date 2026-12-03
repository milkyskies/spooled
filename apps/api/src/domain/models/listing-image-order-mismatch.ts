import { Schema } from "effect"
import { ListingId } from "./listing"

export class ListingImageOrderMismatch extends Schema.TaggedError<ListingImageOrderMismatch>()(
	"ListingImageOrderMismatch",
	{
		listingId: ListingId,
	},
) {
	readonly category = "refused"
	readonly retry = "after-fix"
	readonly fix = "Read the listing again and send the order of all its images"

	override get message() {
		return `The order must name every image of the listing "${this.listingId}" once, and no other image.`
	}
}
