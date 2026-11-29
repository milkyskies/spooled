import { Schema } from "effect"
import { ListingId } from "./listing"

export class ListingNotFound extends Schema.TaggedError<ListingNotFound>()("ListingNotFound", {
	id: ListingId,
}) {
	override get message() {
		return `No listing has the id "${this.id}".`
	}
}
