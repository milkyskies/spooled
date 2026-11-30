import { Effect, Option, Schema, Struct } from "effect"
import { type Design, DesignStatus, NextStep } from "../../domain/models/design"
import { DesignNotFound } from "../../domain/models/design-not-found"
import { Name, Slug } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import { DesignRepository } from "../../domain/repositories/design-repository"

export const UpdateDesignChanges = Schema.Struct({
	name: Schema.optionalKey(Name),
	status: Schema.optionalKey(DesignStatus),
	nextStep: Schema.optionalKey(
		Schema.OptionFromNullOr(
			NextStep.annotate({
				description:
					"The one thing to do next on the design, in a few words, such as Print the coupon. Omit to keep the current one. Pass null to clear it.",
			}),
		),
	),
	notes: Schema.optionalKey(
		Schema.OptionFromNullOr(
			Schema.String.annotate({
				description: "Omit to keep the current notes. Pass null to clear them.",
			}),
		),
	),
})

export const UpdateDesignInput = Schema.Struct({
	slug: Slug,
	...UpdateDesignChanges.fields,
})
export type UpdateDesignInput = typeof UpdateDesignInput.Type

export const updateDesign = (
	input: UpdateDesignInput,
): Effect.Effect<Design, DbError | DesignNotFound, DesignRepository> =>
	Effect.gen(function* () {
		const designs = yield* DesignRepository
		const updated = yield* designs.update(input.slug, Struct.omit(input, ["slug"]))

		if (Option.isNone(updated)) {
			return yield* new DesignNotFound({ slug: input.slug })
		}

		return updated.value
	}).pipe(Effect.withSpan("updateDesign", { attributes: { "design.slug": input.slug } }))
