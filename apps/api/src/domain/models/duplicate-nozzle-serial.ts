import { Schema } from "effect"
import { NozzleSerial } from "./nozzle"

export class DuplicateNozzleSerial extends Schema.TaggedError<DuplicateNozzleSerial>()(
	"DuplicateNozzleSerial",
	{
		serial: NozzleSerial,
	},
) {
	override get message() {
		return `Another nozzle already has the serial "${this.serial}".`
	}
}
