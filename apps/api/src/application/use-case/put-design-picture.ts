import { Effect, Option, Schema } from "effect"
import type { Design } from "../../domain/models/design"
import type { DesignNotFound } from "../../domain/models/design-not-found"
import { DesignPicture, maxPictureBytes, PictureType } from "../../domain/models/design-picture"
import { PictureTooLarge } from "../../domain/models/picture-too-large"
import { UnsupportedPicture } from "../../domain/models/unsupported-picture"
import { Slug } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import { DesignPictureRepository } from "../../domain/repositories/design-picture-repository"
import type { DesignRepository } from "../../domain/repositories/design-repository"
import { pictureType } from "../../domain/services/picture-type"
import { getDesignBySlug } from "./get-design-by-slug"

export const PutDesignPictureInput = Schema.Struct({
	slug: Slug,
	bytes: Schema.Uint8Array,
})
export type PutDesignPictureInput = typeof PutDesignPictureInput.Type

export const putDesignPicture = (
	input: PutDesignPictureInput,
): Effect.Effect<
	Design,
	DbError | DesignNotFound | PictureTooLarge | UnsupportedPicture,
	DesignRepository | DesignPictureRepository
> =>
	Effect.gen(function* () {
		const pictures = yield* DesignPictureRepository
		const { slug, bytes } = input

		if (bytes.length > maxPictureBytes) {
			return yield* new PictureTooLarge({ maxBytes: maxPictureBytes })
		}

		const contentType = pictureType(bytes)

		if (Option.isNone(contentType)) {
			return yield* new UnsupportedPicture({ supported: PictureType.literals })
		}

		const design = yield* getDesignBySlug({ slug })

		yield* pictures.put(
			new DesignPicture({ designId: design.id, contentType: contentType.value, bytes }),
		)

		return yield* getDesignBySlug({ slug })
	}).pipe(Effect.withSpan("putDesignPicture", { attributes: { "design.slug": input.slug } }))
