import { Schema } from "effect"
import { BedKey } from "./values"

export class BedNotFound extends Schema.TaggedError<BedNotFound>()("BedNotFound", {
	key: BedKey,
}) {
	readonly category = "missing"
	readonly retry = "after-fix"
	readonly fix = "Use a key from the build plate list"

	override get message() {
		return `No build plate has the key "${this.key}". Use a key from the build plate list, or create the build plate first.`
	}
}
