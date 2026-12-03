import { Schema } from "effect"
import { FilamentKey } from "./values"

export class FilamentNotFound extends Schema.TaggedError<FilamentNotFound>()("FilamentNotFound", {
	key: FilamentKey,
}) {
	readonly category = "missing"
	readonly retry = "after-fix"

	override get message() {
		return `No filament has the key "${this.key}". Create the filament first, or use a key from the filament list.`
	}
}
