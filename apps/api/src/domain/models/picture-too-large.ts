import { Schema } from "effect"

export class PictureTooLarge extends Schema.TaggedError<PictureTooLarge>()("PictureTooLarge", {
	maxBytes: Schema.Int,
}) {
	override get message() {
		return `A picture can be at most ${this.maxBytes} bytes.`
	}
}
