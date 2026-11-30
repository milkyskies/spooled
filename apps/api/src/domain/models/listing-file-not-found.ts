import { Schema } from "effect"
import { ListingFileId } from "./listing-image"
import { Sku } from "./values"

export class ListingFileNotFound extends Schema.TaggedError<ListingFileNotFound>()(
	"ListingFileNotFound",
	{
		fileId: ListingFileId,
		sku: Sku,
	},
) {
	override get message() {
		return `The product "${this.sku}" has no image file with the id "${this.fileId}".`
	}
}
