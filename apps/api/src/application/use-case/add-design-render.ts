import { Effect, Option, Schema } from "effect"
import type { DesignNotFound } from "../../domain/models/design-not-found"
import { PictureType } from "../../domain/models/design-picture"
import {
	type DesignRender,
	DesignRenderCaption,
	DesignRenderFile,
	DesignRenderId,
	maxRenderBytes,
} from "../../domain/models/design-render"
import { PictureTooLarge } from "../../domain/models/picture-too-large"
import { UnsupportedPicture } from "../../domain/models/unsupported-picture"
import { Slug } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import { DesignRenderRepository } from "../../domain/repositories/design-render-repository"
import type { DesignRepository } from "../../domain/repositories/design-repository"
import { IdGenerator } from "../../domain/services/id-generator"
import { pictureType } from "../../domain/services/picture-type"
import { getDesignBySlug } from "./get-design-by-slug"

export const AddDesignRenderDetails = Schema.Struct({
	caption: Schema.OptionFromOptionalNullOr(
		DesignRenderCaption.annotate({
			description: "What the render shows, such as Front view or In the tank.",
		}),
	),
})

export const AddDesignRenderInput = Schema.Struct({
	slug: Slug,
	...AddDesignRenderDetails.fields,
	bytes: Schema.Uint8Array,
})
export type AddDesignRenderInput = typeof AddDesignRenderInput.Type

export const addDesignRender = (
	input: AddDesignRenderInput,
): Effect.Effect<
	DesignRender,
	DbError | DesignNotFound | PictureTooLarge | UnsupportedPicture,
	DesignRepository | DesignRenderRepository | IdGenerator
> =>
	Effect.gen(function* () {
		const renders = yield* DesignRenderRepository
		const ids = yield* IdGenerator
		const { slug, bytes } = input

		if (bytes.length > maxRenderBytes) {
			return yield* new PictureTooLarge({ maxBytes: maxRenderBytes })
		}

		const contentType = pictureType(bytes)

		if (Option.isNone(contentType)) {
			return yield* new UnsupportedPicture({ supported: PictureType.literals })
		}

		const design = yield* getDesignBySlug({ slug })
		const id = DesignRenderId.make(yield* ids.nextId())

		return yield* renders.add(
			new DesignRenderFile({
				id,
				designId: design.id,
				caption: input.caption,
				contentType: contentType.value,
				bytes,
			}),
		)
	}).pipe(Effect.withSpan("addDesignRender", { attributes: { "design.slug": input.slug } }))
