import { Schema } from "effect"

export class PictureFileUnreadable extends Schema.TaggedError<PictureFileUnreadable>()(
	"PictureFileUnreadable",
	{ path: Schema.String },
) {
	readonly category = "invalid"
	readonly retry = "after-fix"
	readonly fix = "Give the absolute path of a picture file on the machine spooled runs on"

	override get message() {
		return `spooled could not read a file at "${this.path}".`
	}
}
