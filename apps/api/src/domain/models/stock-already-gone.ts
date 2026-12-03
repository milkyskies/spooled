import { Schema } from "effect"
import { Sku } from "./values"

export const StockShortage = Schema.Struct({
	productSku: Sku,
	missing: Schema.Int,
})
export type StockShortage = typeof StockShortage.Type

export class StockAlreadyGone extends Schema.TaggedError<StockAlreadyGone>()("StockAlreadyGone", {
	shortages: Schema.Array(StockShortage),
}) {
	readonly category = "conflict"
	readonly retry = "after-fix"

	override get message() {
		const missing = this.shortages
			.map((shortage) => `${shortage.missing} of ${shortage.productSku}`)
			.join(", ")

		return `Nothing was saved. This takes more items out of stock than are left: ${missing} missing, because they were already sold or taken out.`
	}
}
