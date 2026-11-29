import { Schema } from "effect"
import { Name } from "./values"

export class DuplicatePackagingItemName extends Schema.TaggedError<DuplicatePackagingItemName>()(
	"DuplicatePackagingItemName",
	{ name: Name },
) {
	override get message() {
		return `A packaging item named "${this.name}" already exists.`
	}
}
