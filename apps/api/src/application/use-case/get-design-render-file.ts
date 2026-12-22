import { Effect, Option, Schema } from "effect"
import type { DesignNotFound } from "../../domain/models/design-not-found"
import { type DesignRenderFile, DesignRenderId } from "../../domain/models/design-render"
import { DesignRenderNotFound } from "../../domain/models/design-render-not-found"
import { Slug } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import { DesignRenderRepository } from "../../domain/repositories/design-render-repository"
import type { DesignRepository } from "../../domain/repositories/design-repository"
import { getDesignBySlug } from "./get-design-by-slug"

export const GetDesignRenderFileInput = Schema.Struct({ slug: Slug, renderId: DesignRenderId })
export type GetDesignRenderFileInput = typeof GetDesignRenderFileInput.Type

export const getDesignRenderFile = (
	input: GetDesignRenderFileInput,
): Effect.Effect<
	DesignRenderFile,
	DbError | DesignNotFound | DesignRenderNotFound,
	DesignRepository | DesignRenderRepository
> =>
	Effect.gen(function* () {
		const renders = yield* DesignRenderRepository
		const design = yield* getDesignBySlug(input)
		const found = yield* renders.findFile(design.id, input.renderId)

		if (Option.isNone(found)) {
			return yield* new DesignRenderNotFound({ slug: input.slug, renderId: input.renderId })
		}

		return found.value
	}).pipe(Effect.withSpan("getDesignRenderFile", { attributes: { "design.slug": input.slug } }))
