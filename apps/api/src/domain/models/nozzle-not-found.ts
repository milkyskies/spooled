import { Schema } from "effect"
import { NozzleKey } from "./values"

export class NozzleNotFound extends Schema.TaggedError<NozzleNotFound>()("NozzleNotFound", {
	key: NozzleKey,
}) {
	override get message() {
		return `No nozzle has the key "${this.key}". Use a key from the nozzle list, or create the nozzle first.`
	}
}
