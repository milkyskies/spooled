import { Schema } from "effect"
import { Sku } from "./values"

export class DuplicateProductSku extends Schema.TaggedError<DuplicateProductSku>()(
	"DuplicateProductSku",
	{ sku: Sku },
) {
	readonly category = "conflict"
	readonly retry = "after-fix"
	readonly fix = "Pick another SKU"

	override get message() {
		return `A product with the SKU "${this.sku}" already exists.`
	}
}
