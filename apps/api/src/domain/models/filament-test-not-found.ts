import { Schema } from "effect"
import { FilamentTestId } from "./filament-test"

export class FilamentTestNotFound extends Schema.TaggedError<FilamentTestNotFound>()(
	"FilamentTestNotFound",
	{ id: FilamentTestId },
) {
	override get message() {
		return `No filament test has the id "${this.id}".`
	}
}
