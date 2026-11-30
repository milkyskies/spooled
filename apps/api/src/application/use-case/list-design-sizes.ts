import { Effect, Schema } from "effect"
import type { DesignNotFound } from "../../domain/models/design-not-found"
import type { DesignSize } from "../../domain/models/design-size"
import { Slug } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import type { DesignRepository } from "../../domain/repositories/design-repository"
import { DesignSizeRepository } from "../../domain/repositories/design-size-repository"
import { getDesignBySlug } from "./get-design-by-slug"

export const ListDesignSizesInput = Schema.Struct({ slug: Slug })
export type ListDesignSizesInput = typeof ListDesignSizesInput.Type

export const listDesignSizes = (
	input: ListDesignSizesInput,
): Effect.Effect<
	ReadonlyArray<DesignSize>,
	DbError | DesignNotFound,
	DesignRepository | DesignSizeRepository
> =>
	Effect.gen(function* () {
		const designSizes = yield* DesignSizeRepository
		const design = yield* getDesignBySlug(input)

		return yield* designSizes.findByDesigns([design.id])
	}).pipe(Effect.withSpan("listDesignSizes", { attributes: { "design.slug": input.slug } }))
