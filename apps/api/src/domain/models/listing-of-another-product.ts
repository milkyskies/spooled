import { Schema } from "effect"
import { ListingId } from "./listing"
import { Sku } from "./values"

export class ListingOfAnotherProduct extends Schema.TaggedError<ListingOfAnotherProduct>()(
	"ListingOfAnotherProduct",
	{
		id: ListingId,
		sku: Sku,
		wantedSku: Sku,
	},
) {
	readonly category = "refused"
	readonly retry = "after-fix"

	override get message() {
		return `The listing "${this.id}" sells "${this.sku}", and only a listing of "${this.wantedSku}" can be copied here.`
	}
}
