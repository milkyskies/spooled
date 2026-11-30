import { Schema } from "effect"
import { BedKey } from "./values"

export class DuplicateBedKey extends Schema.TaggedError<DuplicateBedKey>()("DuplicateBedKey", {
	key: BedKey,
}) {
	override get message() {
		return `A build plate with the key "${this.key}" already exists.`
	}
}
