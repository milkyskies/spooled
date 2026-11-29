import { Schema } from "effect"
import { Sku } from "./values"

export class ProductNotFound extends Schema.TaggedError<ProductNotFound>()("ProductNotFound", {
	sku: Sku,
}) {
	override get message() {
		return `No product has the SKU "${this.sku}".`
	}
}
