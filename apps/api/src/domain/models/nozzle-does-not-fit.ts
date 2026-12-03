import { Schema } from "effect"
import { NozzlePosition } from "./fitted-position"
import { NozzleFits } from "./nozzle"
import { NozzleKey } from "./values"

export class NozzleDoesNotFit extends Schema.TaggedError<NozzleDoesNotFit>()("NozzleDoesNotFit", {
	key: NozzleKey,
	position: NozzlePosition,
	fits: NozzleFits,
}) {
	readonly category = "conflict"
	readonly retry = "after-fix"
	readonly fix = "Pick a nozzle that fits that position"

	override get message() {
		return `The nozzle "${this.key}" fits ${this.fits}, so it cannot be the ${this.position}.`
	}
}
