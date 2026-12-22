import { Schema } from "effect"
import { DesignRenderId } from "./design-render"
import { Slug } from "./values"

export class DesignRenderNotFound extends Schema.TaggedError<DesignRenderNotFound>()(
	"DesignRenderNotFound",
	{ slug: Slug, renderId: DesignRenderId },
) {
	readonly category = "missing"
	readonly retry = "after-fix"
	readonly fix = "Read the design's renders with ListDesignRenders for the right id"

	override get message() {
		return `The design "${this.slug}" has no render with the id "${this.renderId}".`
	}
}
