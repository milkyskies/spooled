import { Schema } from "effect"
import { SpoolId } from "./spool"

export class SpoolNotFound extends Schema.TaggedError<SpoolNotFound>()("SpoolNotFound", {
	id: SpoolId,
}) {
	readonly category = "missing"
	readonly retry = "after-fix"

	override get message() {
		return `No spool has the id "${this.id}".`
	}
}
