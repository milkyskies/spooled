import { Effect, Option, Schema, Struct } from "effect"
import { type Design, DesignStatus } from "../../domain/models/design"
import { DesignNotFound } from "../../domain/models/design-not-found"
import type { DuplicateDesignSlug } from "../../domain/models/duplicate-design-slug"
import { Name, Slug } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import { DesignRepository } from "../../domain/repositories/design-repository"
import { Transactor } from "../../domain/repositories/transactor"

export const UpdateDesignChanges = Schema.Struct({
	name: Schema.optionalKey(Name),
	newSlug: Schema.optionalKey(
		Slug.annotate({
			description:
				"The slug the design gets. The old slug keeps finding the design, so a report that still sends it lands. The design's folder name under projects/ in the fab repository must change with it.",
		}),
	),
	status: Schema.optionalKey(DesignStatus),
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
): Effect.Effect<
	Design,
	DbError | DesignNotFound | DuplicateDesignSlug,
	DesignRepository | Transactor
> =>
	Effect.gen(function* () {
		const designs = yield* DesignRepository
		const transactor = yield* Transactor
		const { newSlug, ...changes } = Struct.omit(input, ["slug"])
		const updated = yield* transactor.run(designs.update(input.slug, { ...changes, slug: newSlug }))

		if (Option.isNone(updated)) {
			return yield* new DesignNotFound({ slug: input.slug })
		}

		return updated.value
	}).pipe(Effect.withSpan("updateDesign", { attributes: { "design.slug": input.slug } }))
