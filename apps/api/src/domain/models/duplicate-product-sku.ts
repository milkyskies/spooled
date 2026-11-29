import { Schema } from "effect"
import { Sku } from "./values"

export class DuplicateProductSku extends Schema.TaggedError<DuplicateProductSku>()(
	"DuplicateProductSku",
	{ sku: Sku },
) {
	override get message() {
		return `A product with the SKU "${this.sku}" already exists.`
	}
}
