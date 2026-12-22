import { Schema } from "effect"

export class MultipartPictureInvalid extends Schema.TaggedError<MultipartPictureInvalid>()(
	"MultipartPictureInvalid",
	{},
) {
	readonly category = "invalid"
	readonly retry = "after-fix"
	readonly fix =
		"Send multipart/form-data with a file part named file and an optional text part named caption"

	override get message() {
		return "The request is not multipart form data with a file part named file."
	}
}
