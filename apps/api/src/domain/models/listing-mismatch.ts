import { Schema } from "effect"
import { ListingId } from "./listing"
import { PlatformKey } from "./platform"
import { Sku } from "./values"

export class ListingMismatch extends Schema.TaggedError<ListingMismatch>()("ListingMismatch", {
	listingId: ListingId,
	sku: Sku,
	platform: PlatformKey,
}) {
	readonly category = "refused"
	readonly retry = "after-fix"

	override get message() {
		return `The listing "${this.listingId}" does not sell the SKU "${this.sku}" on ${this.platform}.`
	}
}
