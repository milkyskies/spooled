import { Effect, Option } from "effect"
import type { DesignId } from "../../domain/models/design"
import { DesignNotFound } from "../../domain/models/design-not-found"
import type { Slug } from "../../domain/models/values"
import { DesignRepository } from "../../domain/repositories/design-repository"

export const designIdOf = (slug: Option.Option<Slug>) =>
	Effect.gen(function* () {
		if (Option.isNone(slug)) return Option.none<DesignId>()

		const designs = yield* DesignRepository
		const design = yield* designs.findBySlug(slug.value)

		if (Option.isNone(design)) {
			return yield* new DesignNotFound({ slug: slug.value })
		}

		return Option.some(design.value.id)
	})
