import { Schema } from "effect"

export class PictureTooLarge extends Schema.TaggedError<PictureTooLarge>()("PictureTooLarge", {
	maxBytes: Schema.Int,
}) {
	readonly category = "tooLarge"
	readonly retry = "after-fix"
	readonly fix = "Send a smaller picture"

	override get message() {
		return `A picture can be at most ${this.maxBytes} bytes.`
	}
}
