import { Schema } from "effect"
import { Grams, PositiveGrams } from "./values"

export class NetGramsBelowRemaining extends Schema.TaggedError<NetGramsBelowRemaining>()(
	"NetGramsBelowRemaining",
	{
		netGrams: PositiveGrams,
		remainingGrams: Grams,
	},
) {
	override get message() {
		return `The spool cannot be corrected to ${this.netGrams} g, because ${this.remainingGrams} g are recorded as left on it. Adjust the remaining grams first.`
	}
}
