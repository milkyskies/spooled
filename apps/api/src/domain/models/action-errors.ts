import { Schema } from "effect"
import { ActionId, ActionState } from "./action"

export class ActionNotFound extends Schema.TaggedError<ActionNotFound>()("ActionNotFound", {
	id: ActionId,
}) {
	readonly category = "missing"
	readonly retry = "after-fix"
	readonly fix = "Use an id from the action list"

	override get message() {
		return `No action has the id "${this.id}".`
	}
}

export class ActionCannotChange extends Schema.TaggedError<ActionCannotChange>()(
	"ActionCannotChange",
	{ id: ActionId, state: ActionState, change: Schema.Literals(["retry", "skip"]) },
) {
	readonly category = "conflict"
	readonly retry = "after-fix"
	readonly fix = "Read the action again; only a failed action can be tried again or skipped"

	override get message() {
		return `The action "${this.id}" is ${this.state}, so it cannot be ${this.change === "retry" ? "tried again" : "skipped"}.`
	}
}
