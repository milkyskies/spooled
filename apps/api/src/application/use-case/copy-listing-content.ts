import { Effect, Schema, Struct } from "effect"
import { ListingId } from "../../domain/models/listing"
import { ListingContent } from "../../domain/models/listing-content"
import type { ListingDetail } from "../../domain/models/listing-detail"
import type { ListingNotFound } from "../../domain/models/listing-not-found"
import { ListingOfAnotherProduct } from "../../domain/models/listing-of-another-product"
import type { DbError } from "../../domain/repositories/db-error"
import { ListingImageRepository } from "../../domain/repositories/listing-image-repository"
import { ListingRepository } from "../../domain/repositories/listing-repository"
import { Transactor } from "../../domain/repositories/transactor"
import type { IdGenerator } from "../../domain/services/id-generator"
import { getListing } from "./get-listing"
import { getListingDetail } from "./get-listing-detail"
import type { ListingDetailRepositories } from "./read-listing-details"
import { replaceListingImages } from "./replace-listing-images"

export const CopyListingContentDetails = Schema.Struct({
	fromListingId: ListingId.annotate({
		description: "The id of the listing to copy from, which sells the same product.",
	}),
})

export const CopyListingContentInput = Schema.Struct({
	id: ListingId.annotate({
		description: "The id of the listing whose texts, tags and images are replaced.",
	}),
	...CopyListingContentDetails.fields,
})
export type CopyListingContentInput = typeof CopyListingContentInput.Type

const contentFields = Struct.keys(ListingContent.fields)

export const copyListingContent = (
	input: CopyListingContentInput,
): Effect.Effect<
	ListingDetail,
	DbError | ListingNotFound | ListingOfAnotherProduct,
	ListingRepository | ListingDetailRepositories | Transactor | IdGenerator
> =>
	Effect.gen(function* () {
		const listings = yield* ListingRepository
		const listingImages = yield* ListingImageRepository
		const transactor = yield* Transactor
		const copy = Effect.gen(function* () {
			yield* listings.lock()

			const listing = yield* getListing(input.id)
			const original = yield* getListing(input.fromListingId)

			if (original.productId !== listing.productId) {
				return yield* new ListingOfAnotherProduct({
					id: original.id,
					sku: original.productSku,
					wantedSku: listing.productSku,
				})
			}

			yield* listings.update(listing.id, Struct.pick(original, contentFields))
			yield* replaceListingImages(listing.id, original.id)
			yield* listingImages.removeUnusedFiles(listing.productId)
		})

		yield* transactor.run(copy)

		return yield* getListingDetail(input.id)
	}).pipe(Effect.withSpan("copyListingContent", { attributes: { "listing.id": input.id } }))
