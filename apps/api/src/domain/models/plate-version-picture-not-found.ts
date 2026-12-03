import { Schema } from "effect"
import { PlateVersionId } from "./plate-version"

export class PlateVersionPictureNotFound extends Schema.TaggedError<PlateVersionPictureNotFound>()(
	"PlateVersionPictureNotFound",
	{ id: PlateVersionId },
) {
	readonly category = "missing"
	readonly retry = "after-fix"

	override get message() {
		return `The plate version "${this.id}" has no preview picture.`
	}
}
