import { Schema } from "effect"
import { PictureType } from "./design-picture"

export class UnsupportedPicture extends Schema.TaggedError<UnsupportedPicture>()(
	"UnsupportedPicture",
	{ supported: Schema.Array(PictureType) },
) {
	override get message() {
		return `The file is not a picture of a supported type: ${this.supported.join(", ")}.`
	}
}
