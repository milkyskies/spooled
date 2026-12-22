import { Effect, Schema } from "effect"
import type { DesignNotFound } from "../../domain/models/design-not-found"
import type { DesignRender } from "../../domain/models/design-render"
import { Slug } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import { DesignRenderRepository } from "../../domain/repositories/design-render-repository"
import type { DesignRepository } from "../../domain/repositories/design-repository"
import { getDesignBySlug } from "./get-design-by-slug"

export const ListDesignRendersInput = Schema.Struct({
	slug: Slug.annotate({ description: "The slug of the design, from ListDesigns." }),
})
export type ListDesignRendersInput = typeof ListDesignRendersInput.Type

export const listDesignRenders = (
	input: ListDesignRendersInput,
): Effect.Effect<
	ReadonlyArray<DesignRender>,
	DbError | DesignNotFound,
	DesignRepository | DesignRenderRepository
> =>
	Effect.gen(function* () {
		const renders = yield* DesignRenderRepository
		const design = yield* getDesignBySlug(input)

		return yield* renders.findByDesign(design.id)
	}).pipe(Effect.withSpan("listDesignRenders", { attributes: { "design.slug": input.slug } }))
