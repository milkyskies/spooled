import { Schema } from "effect"
import { WorkshopItemId } from "./workshop-item"

export class WorkshopItemNotFound extends Schema.TaggedError<WorkshopItemNotFound>()(
	"WorkshopItemNotFound",
	{ id: WorkshopItemId },
) {
	override get message() {
		return `No workshop item has the id "${this.id}". Use an id from the workshop item list.`
	}
}
