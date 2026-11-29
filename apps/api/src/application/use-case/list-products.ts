import { Effect, Schema } from "effect"
import type { DesignNotFound } from "../../domain/models/design-not-found"
import type { Product } from "../../domain/models/product"
import { Slug } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import type { DesignRepository } from "../../domain/repositories/design-repository"
import { ProductRepository } from "../../domain/repositories/product-repository"
import { getDesignBySlug } from "./get-design-by-slug"

export const ListProductsInput = Schema.Struct({
	designSlug: Schema.optionalKey(Slug),
})
export type ListProductsInput = typeof ListProductsInput.Type

export const listProducts = (
	input: ListProductsInput,
): Effect.Effect<
	ReadonlyArray<Product>,
	DbError | DesignNotFound,
	DesignRepository | ProductRepository
> =>
	Effect.gen(function* () {
		const products = yield* ProductRepository

		if (input.designSlug === undefined) return yield* products.findAll({})

		const design = yield* getDesignBySlug({ slug: input.designSlug })

		return yield* products.findAll({ designId: design.id })
	}).pipe(Effect.withSpan("listProducts"))
