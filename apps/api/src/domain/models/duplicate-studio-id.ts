import { Schema } from "effect"
import { StudioFilamentId } from "./filament"
import { FilamentKey } from "./values"

export class DuplicateStudioId extends Schema.TaggedError<DuplicateStudioId>()(
	"DuplicateStudioId",
	{ key: FilamentKey, studioId: StudioFilamentId, takenBy: FilamentKey },
) {
	override get message() {
		return `The new filament "${this.key}" would get the Bambu Studio identifier ${this.studioId}, which "${this.takenBy}" already has. Nothing was saved.`
	}
}
