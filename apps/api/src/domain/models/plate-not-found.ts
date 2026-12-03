import { Schema } from "effect"
import { PlateId } from "./plate-id"

export class PlateNotFound extends Schema.TaggedError<PlateNotFound>()("PlateNotFound", {
	id: PlateId,
}) {
	readonly category = "missing"
	readonly retry = "after-fix"

	override get message() {
		return `No plate has the id "${this.id}".`
	}
}
