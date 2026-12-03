import { Schema } from "effect"
import { NozzleKey } from "./values"

export class DuplicateNozzleKey extends Schema.TaggedError<DuplicateNozzleKey>()(
	"DuplicateNozzleKey",
	{
		key: NozzleKey,
	},
) {
	readonly category = "conflict"
	readonly retry = "after-fix"
	readonly fix = "Pick another key"

	override get message() {
		return `A nozzle with the key "${this.key}" already exists.`
	}
}
