import { Schema } from "effect"
import { OrderId } from "./order"

export class DueDateSetByOrder extends Schema.TaggedError<DueDateSetByOrder>()(
	"DueDateSetByOrder",
	{ orderId: OrderId },
) {
	readonly category = "refused"
	readonly retry = "after-fix"

	override get message() {
		return `An entry for an order is due on the order's ship date, so it takes no due date of its own. Set shipBy on the order "${this.orderId}" with UpdateOrder instead.`
	}
}
