import { Schema } from "effect"
import { ListingId } from "./listing"

export class ListingNotFound extends Schema.TaggedError<ListingNotFound>()("ListingNotFound", {
	id: ListingId,
}) {
	readonly category = "missing"
	readonly retry = "after-fix"

	override get message() {
		return `No listing has the id "${this.id}".`
	}
}
