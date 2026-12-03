import { Schema } from "effect"
import { Sku } from "./values"

export class SetResultLocked extends Schema.TaggedError<SetResultLocked>()("SetResultLocked", {
	productSkus: Schema.Array(Sku),
}) {
	readonly category = "conflict"
	readonly retry = "after-fix"

	override get message() {
		return `Nothing was saved, because spooled cannot change whether a print succeeded when it belongs to a product made from several plates: ${this.productSkus.join(", ")}.`
	}
}
