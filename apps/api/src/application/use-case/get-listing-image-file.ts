import { Effect, Option, Schema } from "effect"
import { ListingId } from "../../domain/models/listing"
import { type ListingFileBytes, ListingImageId } from "../../domain/models/listing-image"
import type { ListingImageNotFound } from "../../domain/models/listing-image-not-found"
import { ListingImageNotMade } from "../../domain/models/listing-image-not-made"
import type { ListingNotFound } from "../../domain/models/listing-not-found"
import type { DbError } from "../../domain/repositories/db-error"
import { ListingImageRepository } from "../../domain/repositories/listing-image-repository"
import type { ListingRepository } from "../../domain/repositories/listing-repository"
import { findListingImage } from "./find-listing-image"
import { getListing } from "./get-listing"

export const GetListingImageFileInput = Schema.Struct({
	id: ListingId,
	imageId: ListingImageId,
})
export type GetListingImageFileInput = typeof GetListingImageFileInput.Type

export const getListingImageFile = (
	input: GetListingImageFileInput,
): Effect.Effect<
	ListingFileBytes,
	DbError | ListingNotFound | ListingImageNotFound | ListingImageNotMade,
	ListingRepository | ListingImageRepository
> =>
	Effect.gen(function* () {
		const listingImages = yield* ListingImageRepository
		const listing = yield* getListing(input.id)
		const image = yield* findListingImage(listing.id, input.imageId)
		const file = Option.isSome(image.file)
			? yield* listingImages.findFile(image.file.value.id)
			: Option.none()

		if (Option.isNone(file)) {
			return yield* new ListingImageNotMade({ imageId: image.id })
		}

		return file.value
	}).pipe(Effect.withSpan("getListingImageFile", { attributes: { "listing.id": input.id } }))
