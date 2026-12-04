import { Schema } from "effect"
import { PlateId } from "./plate-id"

export class PlatePictureNotFound extends Schema.TaggedError<PlatePictureNotFound>()(
	"PlatePictureNotFound",
	{ plateId: PlateId },
) {
	readonly category = "missing"
	readonly retry = "after-fix"
	readonly fix = "Store a sliced 3MF of the plate from Bambu Studio"

	override get message() {
		return `The plate "${this.plateId}" has no kept sliced file with a plate picture.`
	}
}
