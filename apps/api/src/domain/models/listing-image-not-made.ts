import { Schema } from "effect"
import { ListingImageId } from "./listing-image"

export class ListingImageNotMade extends Schema.TaggedError<ListingImageNotMade>()(
	"ListingImageNotMade",
	{
		imageId: ListingImageId,
	},
) {
	override get message() {
		return `The image "${this.imageId}" has no file yet.`
	}
}
