import { Schema } from "effect"
import { OrderId } from "./order"

export class OrderNotFound extends Schema.TaggedError<OrderNotFound>()("OrderNotFound", {
	id: OrderId,
}) {
	override get message() {
		return `No order has the id "${this.id}".`
	}
}
