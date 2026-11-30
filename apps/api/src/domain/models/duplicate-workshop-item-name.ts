import { Schema } from "effect"
import { Name } from "./values"

export class DuplicateWorkshopItemName extends Schema.TaggedError<DuplicateWorkshopItemName>()(
	"DuplicateWorkshopItemName",
	{ name: Name },
) {
	override get message() {
		return `A workshop item named "${this.name}" already exists. Capital letters do not make a name different. Update the existing item instead.`
	}
}
