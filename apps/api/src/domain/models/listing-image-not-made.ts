import { Schema } from "effect"
import { ListingImageId } from "./listing-image"

export class ListingImageNotMade extends Schema.TaggedError<ListingImageNotMade>()(
	"ListingImageNotMade",
	{
		imageId: ListingImageId,
	},
) {
	readonly category = "missing"
	readonly retry = "after-fix"
	readonly fix = "Upload the image's file first"

	override get message() {
		return `The image "${this.imageId}" has no file yet.`
	}
}
