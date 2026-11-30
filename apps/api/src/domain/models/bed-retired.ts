import { Schema } from "effect"
import { BedKey } from "./values"

export class BedRetired extends Schema.TaggedError<BedRetired>()("BedRetired", {
	key: BedKey,
}) {
	override get message() {
		return `The build plate "${this.key}" is retired, so it cannot be fitted.`
	}
}
