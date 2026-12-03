import { Schema } from "effect"
import { FilamentTestId } from "./filament-test"

export class FilamentTestNotFound extends Schema.TaggedError<FilamentTestNotFound>()(
	"FilamentTestNotFound",
	{ id: FilamentTestId },
) {
	readonly category = "missing"
	readonly retry = "after-fix"

	override get message() {
		return `No filament test has the id "${this.id}".`
	}
}
