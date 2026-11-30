import { Schema } from "effect"
import { NozzleKey } from "./values"

export class DuplicateNozzleKey extends Schema.TaggedError<DuplicateNozzleKey>()(
	"DuplicateNozzleKey",
	{
		key: NozzleKey,
	},
) {
	override get message() {
		return `A nozzle with the key "${this.key}" already exists.`
	}
}
