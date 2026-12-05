import { Schema } from "effect"
import { ShoppingItemId, ShoppingItemState } from "./shopping-item"
import { Name } from "./values"

export class ShoppingItemNotFound extends Schema.TaggedError<ShoppingItemNotFound>()(
	"ShoppingItemNotFound",
	{ id: ShoppingItemId },
) {
	readonly category = "missing"
	readonly retry = "after-fix"
	readonly fix = "Use an id from ListShoppingList"

	override get message() {
		return `No shopping item has the id "${this.id}".`
	}
}

export class ShoppingItemAlreadyNeeded extends Schema.TaggedError<ShoppingItemAlreadyNeeded>()(
	"ShoppingItemAlreadyNeeded",
	{ name: Name },
) {
	readonly category = "conflict"
	readonly retry = "after-fix"
	readonly fix = "Change the item that is already needed, or drop one of the two"

	override get message() {
		return `"${this.name}" is already on the shopping list as needed. Capital letters do not make a name different.`
	}
}

export class ShoppingItemSettled extends Schema.TaggedError<ShoppingItemSettled>()(
	"ShoppingItemSettled",
	{ name: Name, state: ShoppingItemState },
) {
	readonly category = "conflict"
	readonly retry = "after-fix"
	readonly fix = "Put it back on the list with UpdateShoppingItem and state needed first"

	override get message() {
		return `"${this.name}" is already ${this.state}.`
	}
}
