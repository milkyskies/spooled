import { Schema } from "effect"
import { OrderId } from "./order"

export class OrderNotFound extends Schema.TaggedError<OrderNotFound>()("OrderNotFound", {
	id: OrderId,
}) {
	readonly category = "missing"
	readonly retry = "after-fix"

	override get message() {
		return `No order has the id "${this.id}".`
	}
}
