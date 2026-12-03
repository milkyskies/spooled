import { Schema } from "effect"
import { PlateVersionId } from "./plate-version"

export class PlateVersionNotFound extends Schema.TaggedError<PlateVersionNotFound>()(
	"PlateVersionNotFound",
	{ id: PlateVersionId },
) {
	readonly category = "missing"
	readonly retry = "after-fix"

	override get message() {
		return `No plate version has the id "${this.id}".`
	}
}
