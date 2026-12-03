import { Schema } from "effect"
import { BedKey } from "./values"

export class BedRetired extends Schema.TaggedError<BedRetired>()("BedRetired", {
	key: BedKey,
}) {
	readonly category = "conflict"
	readonly retry = "after-fix"
	readonly fix = "Pick a build plate that is not retired"

	override get message() {
		return `The build plate "${this.key}" is retired, so it cannot be fitted.`
	}
}
