import { Schema } from "effect"
import { FittedPosition } from "./fitted-position"

export class NothingToRemember extends Schema.TaggedError<NothingToRemember>()(
	"NothingToRemember",
	{
		position: FittedPosition,
	},
) {
	override get message() {
		return `There is nothing to remember for the ${this.position}. The printer reports no id there, nothing is fitted there, the report contradicts what is fitted, or an item already has an id recorded.`
	}
}
