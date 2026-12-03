import { Schema } from "effect"
import { PlateId } from "./plate-id"
import { Name } from "./values"

export class PlateInUse extends Schema.TaggedError<PlateInUse>()("PlateInUse", {
	id: PlateId,
	name: Name,
	usedBy: Schema.Literals(["print_job", "queue_entry"]),
}) {
	readonly category = "conflict"
	readonly retry = "after-fix"

	override get message() {
		const user = this.usedBy === "print_job" ? "a print job" : "a queue entry"

		return `The plate "${this.name}" cannot be removed, because ${user} uses it.`
	}
}
