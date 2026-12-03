import { Schema } from "effect"
import { Slug } from "./values"

export class DesignPictureNotFound extends Schema.TaggedError<DesignPictureNotFound>()(
	"DesignPictureNotFound",
	{ slug: Slug },
) {
	readonly category = "missing"
	readonly retry = "after-fix"

	override get message() {
		return `The design "${this.slug}" has no picture.`
	}
}
