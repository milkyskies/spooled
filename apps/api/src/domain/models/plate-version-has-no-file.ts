import { Schema } from "effect"
import { PlateVersionId } from "./plate-version"

export class PlateVersionHasNoFile extends Schema.TaggedError<PlateVersionHasNoFile>()(
	"PlateVersionHasNoFile",
	{ id: PlateVersionId, number: Schema.Int },
) {
	readonly category = "refused"
	readonly retry = "after-fix"
	readonly fix =
		"Slice the plate again and upload the file, which begins a new version or joins this one when the model is the same"

	override get message() {
		return `Version ${this.number} has no sliced file kept, so it cannot be printed again.`
	}
}
