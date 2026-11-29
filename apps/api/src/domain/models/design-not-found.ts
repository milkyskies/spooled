import { Schema } from "effect"
import { Slug } from "./values"

export class DesignNotFound extends Schema.TaggedError<DesignNotFound>()("DesignNotFound", {
	slug: Slug,
}) {
	override get message() {
		return `No design has the slug "${this.slug}".`
	}
}
