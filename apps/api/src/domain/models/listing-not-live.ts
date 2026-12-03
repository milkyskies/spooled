import { Schema } from "effect"
import { ListingId, ListingStatus } from "./listing"

export class ListingNotLive extends Schema.TaggedError<ListingNotLive>()("ListingNotLive", {
	id: ListingId,
	status: ListingStatus,
}) {
	readonly category = "conflict"
	readonly retry = "after-fix"

	override get message() {
		return `The listing "${this.id}" is ${this.status}. Only a live listing is marked as updated in the shop.`
	}
}
