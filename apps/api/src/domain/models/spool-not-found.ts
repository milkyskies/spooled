import { Schema } from "effect"
import { SpoolId } from "./spool"

export class SpoolNotFound extends Schema.TaggedError<SpoolNotFound>()("SpoolNotFound", {
	id: SpoolId,
}) {
	override get message() {
		return `No spool has the id "${this.id}".`
	}
}
