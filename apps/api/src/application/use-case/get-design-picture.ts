import { Effect, Option, Schema } from "effect"
import type { DesignNotFound } from "../../domain/models/design-not-found"
import type { DesignPicture } from "../../domain/models/design-picture"
import { DesignPictureNotFound } from "../../domain/models/design-picture-not-found"
import { Slug } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import { DesignPictureRepository } from "../../domain/repositories/design-picture-repository"
import type { DesignRepository } from "../../domain/repositories/design-repository"
import { getDesignBySlug } from "./get-design-by-slug"

export const GetDesignPictureInput = Schema.Struct({ slug: Slug })
export type GetDesignPictureInput = typeof GetDesignPictureInput.Type

export const getDesignPicture = (
	input: GetDesignPictureInput,
): Effect.Effect<
	DesignPicture,
	DbError | DesignNotFound | DesignPictureNotFound,
	DesignRepository | DesignPictureRepository
> =>
	Effect.gen(function* () {
		const pictures = yield* DesignPictureRepository
		const design = yield* getDesignBySlug(input)
		const found = yield* pictures.find(design.id)

		if (Option.isNone(found)) {
			return yield* new DesignPictureNotFound({ slug: input.slug })
		}

		return found.value
	}).pipe(Effect.withSpan("getDesignPicture", { attributes: { "design.slug": input.slug } }))
