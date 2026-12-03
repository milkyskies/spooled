import { Schema } from "effect"
import { NozzleSerial } from "./nozzle"

export class DuplicateNozzleSerial extends Schema.TaggedError<DuplicateNozzleSerial>()(
	"DuplicateNozzleSerial",
	{
		serial: NozzleSerial,
	},
) {
	readonly category = "conflict"
	readonly retry = "after-fix"
	readonly fix = "Check the serial on the nozzle"

	override get message() {
		return `Another nozzle already has the serial "${this.serial}".`
	}
}
