import { Schema } from "effect"
import { ListingId } from "./listing"

export class ListingImageOrderMismatch extends Schema.TaggedError<ListingImageOrderMismatch>()(
	"ListingImageOrderMismatch",
	{
		listingId: ListingId,
	},
) {
	override get message() {
		return `The order must name every image of the listing "${this.listingId}" once, and no other image.`
	}
}
