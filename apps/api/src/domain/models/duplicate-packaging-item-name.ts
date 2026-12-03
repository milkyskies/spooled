import { Schema } from "effect"
import { Name } from "./values"

export class DuplicatePackagingItemName extends Schema.TaggedError<DuplicatePackagingItemName>()(
	"DuplicatePackagingItemName",
	{ name: Name },
) {
	readonly category = "conflict"
	readonly retry = "after-fix"
	readonly fix = "Pick another name"

	override get message() {
		return `A packaging item named "${this.name}" already exists.`
	}
}
