import { Effect } from "effect"
import type { ListingId } from "../../domain/models/listing"
import type { ListingImageId, ListingImageRecord } from "../../domain/models/listing-image"
import { ListingImageNotFound } from "../../domain/models/listing-image-not-found"
import type { DbError } from "../../domain/repositories/db-error"
import { ListingImageRepository } from "../../domain/repositories/listing-image-repository"

export const findListingImage = (
	listingId: ListingId,
	imageId: ListingImageId,
): Effect.Effect<ListingImageRecord, DbError | ListingImageNotFound, ListingImageRepository> =>
	Effect.gen(function* () {
		const listingImages = yield* ListingImageRepository
		const images = yield* listingImages.findByListings([listingId])
		const found = images.find((image) => image.id === imageId)

		if (found === undefined) {
			return yield* new ListingImageNotFound({ listingId, imageId })
		}

		return found
	}).pipe(Effect.withSpan("findListingImage", { attributes: { "listing.id": listingId } }))
