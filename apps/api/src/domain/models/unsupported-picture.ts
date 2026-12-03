import { Schema } from "effect"
import { PictureType } from "./design-picture"

export class UnsupportedPicture extends Schema.TaggedError<UnsupportedPicture>()(
	"UnsupportedPicture",
	{ supported: Schema.Array(PictureType) },
) {
	readonly category = "unsupported"
	readonly retry = "after-fix"
	readonly fix = "Send a JPEG, PNG or WebP picture"

	override get message() {
		return `The file is not a picture of a supported type: ${this.supported.join(", ")}.`
	}
}
