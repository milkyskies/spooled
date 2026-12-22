import { Effect, Schema } from "effect"
import type { DesignNotFound } from "../../domain/models/design-not-found"
import { DesignRenderId } from "../../domain/models/design-render"
import { DesignRenderNotFound } from "../../domain/models/design-render-not-found"
import { Slug } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import { DesignRenderRepository } from "../../domain/repositories/design-render-repository"
import type { DesignRepository } from "../../domain/repositories/design-repository"
import { getDesignBySlug } from "./get-design-by-slug"

export const RemoveDesignRenderInput = Schema.Struct({
	slug: Slug.annotate({ description: "The slug of the design, from ListDesigns." }),
	renderId: DesignRenderId.annotate({
		description: "The id of the render, from ListDesignRenders.",
	}),
})
export type RemoveDesignRenderInput = typeof RemoveDesignRenderInput.Type

export const removeDesignRender = (
	input: RemoveDesignRenderInput,
): Effect.Effect<
	void,
	DbError | DesignNotFound | DesignRenderNotFound,
	DesignRepository | DesignRenderRepository
> =>
	Effect.gen(function* () {
		const renders = yield* DesignRenderRepository
		const design = yield* getDesignBySlug(input)
		const removed = yield* renders.remove(design.id, input.renderId)

		if (!removed) {
			return yield* new DesignRenderNotFound({ slug: input.slug, renderId: input.renderId })
		}
	}).pipe(Effect.withSpan("removeDesignRender", { attributes: { "design.slug": input.slug } }))
