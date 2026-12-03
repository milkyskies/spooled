import { Schema } from "effect"
import { SpoolId } from "./spool"
import { PurchaseFacts } from "./spool-purchase"

export class SpoolPurchaseChanged extends Schema.TaggedError<SpoolPurchaseChanged>()(
	"SpoolPurchaseChanged",
	{
		id: SpoolId,
		current: PurchaseFacts,
	},
) {
	readonly category = "conflict"
	readonly retry = "after-fix"

	override get message() {
		return "This spool's purchase changed since you opened it, so nothing was saved. Check the current figures and send your correction again."
	}
}
