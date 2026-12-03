import { Schema } from "effect"
import { ExpenseId } from "./expense"

export class ExpenseNotFound extends Schema.TaggedError<ExpenseNotFound>()("ExpenseNotFound", {
	id: ExpenseId,
}) {
	readonly category = "missing"
	readonly retry = "after-fix"

	override get message() {
		return `No expense has the id "${this.id}". Use an id from the expense list.`
	}
}
