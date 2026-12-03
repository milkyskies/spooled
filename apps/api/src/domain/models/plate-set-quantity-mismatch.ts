import { Schema } from "effect"
import { Quantity } from "./print-job"
import { Name, Sku } from "./values"

export class PlateSetQuantityMismatch extends Schema.TaggedError<PlateSetQuantityMismatch>()(
	"PlateSetQuantityMismatch",
	{ sku: Sku, quantity: Quantity, plateName: Name, plateQuantity: Quantity },
) {
	readonly category = "refused"
	readonly retry = "after-fix"

	override get message() {
		return `Every plate that makes the SKU "${this.sku}" must list the same quantity. The plate "${this.plateName}" lists ${this.plateQuantity}, not ${this.quantity}.`
	}
}
