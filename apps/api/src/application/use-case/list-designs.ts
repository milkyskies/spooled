import { Effect, Schema } from "effect"
import type { Design } from "../../domain/models/design"
import type { DbError } from "../../domain/repositories/db-error"
import { DesignRepository } from "../../domain/repositories/design-repository"

export const ListDesignsInput = Schema.Struct({})
export type ListDesignsInput = typeof ListDesignsInput.Type

export const listDesigns = (
	_input: ListDesignsInput,
): Effect.Effect<ReadonlyArray<Design>, DbError, DesignRepository> =>
	Effect.gen(function* () {
		const designs = yield* DesignRepository

		return yield* designs.findAll()
	}).pipe(Effect.withSpan("listDesigns"))
