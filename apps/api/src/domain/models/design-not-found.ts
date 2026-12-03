import { Schema } from "effect"
import { Slug } from "./values"

export class DesignNotFound extends Schema.TaggedError<DesignNotFound>()("DesignNotFound", {
	slug: Slug,
}) {
	readonly category = "missing"
	readonly retry = "after-fix"
	readonly fix = "Use a slug from the design list"

	override get message() {
		return `No design has the slug "${this.slug}".`
	}
}
