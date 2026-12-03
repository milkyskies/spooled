import { Schema } from "effect"
import { Slug } from "./values"

export class DuplicateDesignSlug extends Schema.TaggedError<DuplicateDesignSlug>()(
	"DuplicateDesignSlug",
	{ slug: Slug },
) {
	readonly category = "conflict"
	readonly retry = "after-fix"
	readonly fix = "Pick another slug"

	override get message() {
		return `A design with the slug "${this.slug}" already exists.`
	}
}
