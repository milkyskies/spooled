import { Effect, Schema } from "effect"
import type { Design } from "../../domain/models/design"
import type { DesignNotFound } from "../../domain/models/design-not-found"
import { DesignPictureNotFound } from "../../domain/models/design-picture-not-found"
import { Slug } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import { DesignPictureRepository } from "../../domain/repositories/design-picture-repository"
import type { DesignRepository } from "../../domain/repositories/design-repository"
import { getDesignBySlug } from "./get-design-by-slug"

export const DeleteDesignPictureInput = Schema.Struct({ slug: Slug })
export type DeleteDesignPictureInput = typeof DeleteDesignPictureInput.Type

export const deleteDesignPicture = (
	input: DeleteDesignPictureInput,
): Effect.Effect<
	Design,
	DbError | DesignNotFound | DesignPictureNotFound,
	DesignRepository | DesignPictureRepository
> =>
	Effect.gen(function* () {
		const pictures = yield* DesignPictureRepository
		const design = yield* getDesignBySlug(input)
		const removed = yield* pictures.remove(design.id)

		if (!removed) {
			return yield* new DesignPictureNotFound({ slug: input.slug })
		}

		return yield* getDesignBySlug(input)
	}).pipe(Effect.withSpan("deleteDesignPicture", { attributes: { "design.slug": input.slug } }))
