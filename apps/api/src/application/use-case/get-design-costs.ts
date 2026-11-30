import { Effect, Schema } from "effect"
import type { DesignCosts } from "../../domain/models/design-costs"
import type { DesignNotFound } from "../../domain/models/design-not-found"
import { Slug } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import type { DesignRepository } from "../../domain/repositories/design-repository"
import { designCosts } from "../../domain/services/design-costs"
import { getDesignBySlug } from "./get-design-by-slug"
import { type DesignCostRepositories, readDesignCostBooks } from "./read-design-cost-books"

export const GetDesignCostsInput = Schema.Struct({ slug: Slug })
export type GetDesignCostsInput = typeof GetDesignCostsInput.Type

export const getDesignCosts = (
	input: GetDesignCostsInput,
): Effect.Effect<
	DesignCosts,
	DbError | DesignNotFound,
	DesignRepository | DesignCostRepositories
> =>
	Effect.gen(function* () {
		const design = yield* getDesignBySlug(input)
		const books = yield* readDesignCostBooks

		return designCosts(design, books)
	}).pipe(Effect.withSpan("getDesignCosts", { attributes: { "design.slug": input.slug } }))
