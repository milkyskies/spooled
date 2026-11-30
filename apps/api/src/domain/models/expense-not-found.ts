import { Schema } from "effect"
import { ExpenseId } from "./expense"

export class ExpenseNotFound extends Schema.TaggedError<ExpenseNotFound>()("ExpenseNotFound", {
	id: ExpenseId,
}) {
	override get message() {
		return `No expense has the id "${this.id}". Use an id from the expense list.`
	}
}
