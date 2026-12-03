import { Schema } from "effect"
import { FilamentKey } from "./values"

export class DuplicateFilamentKey extends Schema.TaggedError<DuplicateFilamentKey>()(
	"DuplicateFilamentKey",
	{ key: FilamentKey },
) {
	readonly category = "conflict"
	readonly retry = "after-fix"
	readonly fix = "Pick another key"

	override get message() {
		return `A filament with the key "${this.key}" already exists.`
	}
}
