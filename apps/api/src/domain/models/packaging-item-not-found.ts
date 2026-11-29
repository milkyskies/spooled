import { Schema } from "effect"
import { Name } from "./values"

export class PackagingItemNotFound extends Schema.TaggedError<PackagingItemNotFound>()(
	"PackagingItemNotFound",
	{ name: Name },
) {
	override get message() {
		return `No packaging item is named "${this.name}".`
	}
}
