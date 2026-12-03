import { Schema } from "effect"
import { PlatformKey } from "./platform"
import { CalendarDate } from "./values"

export class FeeRuleNotFound extends Schema.TaggedError<FeeRuleNotFound>()("FeeRuleNotFound", {
	platform: PlatformKey,
	orderedOn: CalendarDate,
}) {
	readonly category = "refused"
	readonly retry = "after-fix"

	override get message() {
		return `No fee rule for ${this.platform} was in force on ${this.orderedOn}. Record the rule with SetPlatformFee, then record the order again.`
	}
}
