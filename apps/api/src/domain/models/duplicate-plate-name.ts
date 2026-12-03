import { Schema } from "effect"
import { Name, Slug } from "./values"

export class DuplicatePlateName extends Schema.TaggedError<DuplicatePlateName>()(
	"DuplicatePlateName",
	{ designSlug: Slug, name: Name },
) {
	readonly category = "conflict"
	readonly retry = "after-fix"
	readonly fix = "Pick another name"

	override get message() {
		return `The design "${this.designSlug}" already has a plate named "${this.name}".`
	}
}
