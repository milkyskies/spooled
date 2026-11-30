import { Effect, Schema } from "effect"
import { ListingId } from "../../domain/models/listing"
import type { ListingDetail } from "../../domain/models/listing-detail"
import { ListingImageId } from "../../domain/models/listing-image"
import type { ListingImageNotFound } from "../../domain/models/listing-image-not-found"
import type { ListingNotFound } from "../../domain/models/listing-not-found"
import type { DbError } from "../../domain/repositories/db-error"
import { ListingImageRepository } from "../../domain/repositories/listing-image-repository"
import { ListingRepository } from "../../domain/repositories/listing-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { findListingImage } from "./find-listing-image"
import { getListing } from "./get-listing"
import { getListingDetail } from "./get-listing-detail"
import type { ListingDetailRepositories } from "./read-listing-details"

export const RemoveListingImageInput = Schema.Struct({
	id: ListingId.annotate({ description: "The id of the listing, from ListListings." }),
	imageId: ListingImageId.annotate({ description: "The id of the image, from GetListing." }),
})
export type RemoveListingImageInput = typeof RemoveListingImageInput.Type

export const removeListingImage = (
	input: RemoveListingImageInput,
): Effect.Effect<
	ListingDetail,
	DbError | ListingNotFound | ListingImageNotFound,
	ListingRepository | ListingDetailRepositories | Transactor
> =>
	Effect.gen(function* () {
		const listings = yield* ListingRepository
		const listingImages = yield* ListingImageRepository
		const transactor = yield* Transactor
		const remove = Effect.gen(function* () {
			yield* listings.lock()

			const listing = yield* getListing(input.id)
			const image = yield* findListingImage(input.id, input.imageId)

			yield* listingImages.remove(image.id)
			yield* listingImages.removeUnusedFiles(listing.productId)
		})

		yield* transactor.run(remove)

		return yield* getListingDetail(input.id)
	}).pipe(Effect.withSpan("removeListingImage", { attributes: { "listing.id": input.id } }))
