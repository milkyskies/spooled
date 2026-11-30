import { Schema } from "effect"
import { BedKey } from "./values"

export class BedNotFound extends Schema.TaggedError<BedNotFound>()("BedNotFound", {
	key: BedKey,
}) {
	override get message() {
		return `No build plate has the key "${this.key}". Use a key from the build plate list, or create the build plate first.`
	}
}
