import { Effect, Option, Schema } from "effect"
import type { Design } from "../../domain/models/design"
import { DesignNotFound } from "../../domain/models/design-not-found"
import { Slug } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import { DesignRepository } from "../../domain/repositories/design-repository"

export const GetDesignBySlugInput = Schema.Struct({
	slug: Slug,
})
export type GetDesignBySlugInput = typeof GetDesignBySlugInput.Type

export const getDesignBySlug = (
	input: GetDesignBySlugInput,
): Effect.Effect<Design, DbError | DesignNotFound, DesignRepository> =>
	Effect.gen(function* () {
		const designs = yield* DesignRepository
		const found = yield* designs.findBySlug(input.slug)

		if (Option.isNone(found)) {
			return yield* new DesignNotFound({ slug: input.slug })
		}

		return found.value
	}).pipe(Effect.withSpan("getDesignBySlug", { attributes: { "design.slug": input.slug } }))
