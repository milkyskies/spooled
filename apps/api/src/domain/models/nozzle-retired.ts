import { Schema } from "effect"
import { NozzleKey } from "./values"

export class NozzleRetired extends Schema.TaggedError<NozzleRetired>()("NozzleRetired", {
	key: NozzleKey,
}) {
	override get message() {
		return `The nozzle "${this.key}" is retired, so it cannot be fitted.`
	}
}
