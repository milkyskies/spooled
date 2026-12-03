import { Schema } from "effect"
import { QueueEntryId } from "./queue-entry"

export class QueueEntryNotFound extends Schema.TaggedError<QueueEntryNotFound>()(
	"QueueEntryNotFound",
	{ id: QueueEntryId },
) {
	readonly category = "missing"
	readonly retry = "after-fix"

	override get message() {
		return `No queue entry has the id "${this.id}".`
	}
}
