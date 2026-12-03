import { Schema } from "effect"
import { Sku } from "./values"

export class ProductNotFound extends Schema.TaggedError<ProductNotFound>()("ProductNotFound", {
	sku: Sku,
}) {
	readonly category = "missing"
	readonly retry = "after-fix"
	readonly fix = "Use a SKU from the product list"

	override get message() {
		return `No product has the SKU "${this.sku}".`
	}
}
