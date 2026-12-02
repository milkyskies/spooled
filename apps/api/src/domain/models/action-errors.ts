import { Schema } from "effect"
import { ActionId, ActionState } from "./action"

export class ActionNotFound extends Schema.TaggedError<ActionNotFound>()("ActionNotFound", {
	id: ActionId,
}) {
	override get message() {
		return `No action has the id "${this.id}".`
	}
}

export class ActionCannotChange extends Schema.TaggedError<ActionCannotChange>()(
	"ActionCannotChange",
	{ id: ActionId, state: ActionState, change: Schema.Literals(["retry", "skip"]) },
) {
	override get message() {
		return `The action "${this.id}" is ${this.state}, so it cannot be ${this.change === "retry" ? "tried again" : "skipped"}.`
	}
}
