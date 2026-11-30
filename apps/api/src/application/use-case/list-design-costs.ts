import { Effect, Schema } from "effect"
import type { DesignCosts } from "../../domain/models/design-costs"
import type { DbError } from "../../domain/repositories/db-error"
import { DesignRepository } from "../../domain/repositories/design-repository"
import { designCosts } from "../../domain/services/design-costs"
import { type DesignCostRepositories, readDesignCostBooks } from "./read-design-cost-books"

export const ListDesignCostsInput = Schema.Struct({})
export type ListDesignCostsInput = typeof ListDesignCostsInput.Type

export const listDesignCosts = (
	_input: ListDesignCostsInput,
): Effect.Effect<ReadonlyArray<DesignCosts>, DbError, DesignRepository | DesignCostRepositories> =>
	Effect.gen(function* () {
		const designs = yield* DesignRepository
		const found = yield* designs.findAll()
		const books = yield* readDesignCostBooks

		return found.map((design) => designCosts(design, books))
	}).pipe(Effect.withSpan("listDesignCosts"))
