import { Schema } from "effect"
import { PlateId } from "./plate-id"
import { Name } from "./values"

export class PlateHasPrintJobs extends Schema.TaggedError<PlateHasPrintJobs>()(
	"PlateHasPrintJobs",
	{ id: PlateId, name: Name },
) {
	readonly category = "conflict"
	readonly retry = "after-fix"

	override get message() {
		return `The plate "${this.name}" has already been printed, and changing what it prints would rewrite what those prints cost. Record a new plate instead.`
	}
}
