import { Effect, Schema } from "effect"
import { ListingId } from "../../domain/models/listing"
import type { ListingDetail } from "../../domain/models/listing-detail"
import { ListingImageId } from "../../domain/models/listing-image"
import { ListingImageOrderMismatch } from "../../domain/models/listing-image-order-mismatch"
import type { ListingNotFound } from "../../domain/models/listing-not-found"
import type { DbError } from "../../domain/repositories/db-error"
import { ListingImageRepository } from "../../domain/repositories/listing-image-repository"
import { ListingRepository } from "../../domain/repositories/listing-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { getListing } from "./get-listing"
import { getListingDetail } from "./get-listing-detail"
import type { ListingDetailRepositories } from "./read-listing-details"

export const ReorderListingImagesDetails = Schema.Struct({
	imageIds: Schema.Array(ListingImageId).annotate({
		description: "The id of every image of the listing, each once, in the new order.",
	}),
})

export const ReorderListingImagesInput = Schema.Struct({
	id: ListingId.annotate({ description: "The id of the listing, from ListListings." }),
	...ReorderListingImagesDetails.fields,
})
export type ReorderListingImagesInput = typeof ReorderListingImagesInput.Type

export const reorderListingImages = (
	input: ReorderListingImagesInput,
): Effect.Effect<
	ListingDetail,
	DbError | ListingNotFound | ListingImageOrderMismatch,
	ListingRepository | ListingDetailRepositories | Transactor
> =>
	Effect.gen(function* () {
		const listings = yield* ListingRepository
		const listingImages = yield* ListingImageRepository
		const transactor = yield* Transactor
		const reorder = Effect.gen(function* () {
			yield* listings.lock()

			const listing = yield* getListing(input.id)
			const images = yield* listingImages.findByListings([listing.id])
			const wanted = new Set(input.imageIds)
			const isWholeOrder =
				input.imageIds.length === images.length && images.every((image) => wanted.has(image.id))

			if (!isWholeOrder) {
				return yield* new ListingImageOrderMismatch({ listingId: listing.id })
			}

			yield* listingImages.setOrder(input.imageIds)
		})

		yield* transactor.run(reorder)

		return yield* getListingDetail(input.id)
	}).pipe(Effect.withSpan("reorderListingImages", { attributes: { "listing.id": input.id } }))
