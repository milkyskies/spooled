import { Effect, Option, Schema } from "effect"
import { type Design, DesignId, DesignStatus, NextStep } from "../../domain/models/design"
import { DuplicateDesignSlug } from "../../domain/models/duplicate-design-slug"
import { Name, Slug } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import { DesignRepository } from "../../domain/repositories/design-repository"
import { IdGenerator } from "../../domain/services/id-generator"

export const CreateDesignInput = Schema.Struct({
	slug: Slug.annotate({
		description: "The design's folder name under projects/ in the fab repository.",
	}),
	name: Name,
	status: Schema.OptionFromOptionalNullOr(
		DesignStatus.annotate({ description: "Defaults to drafting." }),
	),
	nextStep: Schema.OptionFromOptionalNullOr(NextStep),
	notes: Schema.OptionFromOptionalNullOr(Schema.String),
})
export type CreateDesignInput = typeof CreateDesignInput.Type

export const createDesign = (
	input: CreateDesignInput,
): Effect.Effect<Design, DbError | DuplicateDesignSlug, DesignRepository | IdGenerator> =>
	Effect.gen(function* () {
		const designs = yield* DesignRepository
		const ids = yield* IdGenerator
		const id = DesignId.make(yield* ids.nextId())

		const inserted = yield* designs.insert({
			id,
			slug: input.slug,
			name: input.name,
			status: Option.getOrElse(input.status, () => "drafting" as const),
			nextStep: input.nextStep,
			notes: input.notes,
		})

		if (Option.isNone(inserted)) {
			return yield* new DuplicateDesignSlug({ slug: input.slug })
		}

		return inserted.value
	}).pipe(Effect.withSpan("createDesign", { attributes: { "design.slug": input.slug } }))
