import { Effect, Schema } from "effect"
import type { DesignNotFound } from "../../domain/models/design-not-found"
import { type DesignSize, DesignSizeValue } from "../../domain/models/design-size"
import { Slug } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import type { DesignRepository } from "../../domain/repositories/design-repository"
import { DesignSizeRepository } from "../../domain/repositories/design-size-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { getDesignBySlug } from "./get-design-by-slug"
import { listDesignSizes } from "./list-design-sizes"

export const SetDesignSizesDetails = Schema.Struct({
	sizes: Schema.Array(DesignSizeValue)
		.check(
			Schema.isMaxLength(200),
			Schema.makeFilter(
				(sizes: ReadonlyArray<DesignSizeValue>) =>
					new Set(sizes.map((size) => size.key)).size === sizes.length,
				{ expected: "each key listed once" },
			),
		)
		.annotate({ description: "Every size of the design. A size left out is removed." }),
})

export const SetDesignSizesInput = Schema.Struct({
	slug: Slug,
	...SetDesignSizesDetails.fields,
})
export type SetDesignSizesInput = typeof SetDesignSizesInput.Type

export const setDesignSizes = (
	input: SetDesignSizesInput,
): Effect.Effect<
	ReadonlyArray<DesignSize>,
	DbError | DesignNotFound,
	DesignRepository | DesignSizeRepository | Transactor
> =>
	Effect.gen(function* () {
		const designSizes = yield* DesignSizeRepository
		const transactor = yield* Transactor
		const design = yield* getDesignBySlug({ slug: input.slug })

		yield* transactor.run(designSizes.replace(design.id, input.sizes))

		return yield* listDesignSizes({ slug: input.slug })
	}).pipe(Effect.withSpan("setDesignSizes", { attributes: { "design.slug": input.slug } }))
