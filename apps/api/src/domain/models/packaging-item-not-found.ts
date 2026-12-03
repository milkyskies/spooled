import { Schema } from "effect"
import { Name } from "./values"

export class PackagingItemNotFound extends Schema.TaggedError<PackagingItemNotFound>()(
	"PackagingItemNotFound",
	{ name: Name },
) {
	readonly category = "missing"
	readonly retry = "after-fix"

	override get message() {
		return `No packaging item is named "${this.name}".`
	}
}
