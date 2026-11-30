import { Effect, Option, Schema, Struct } from "effect"
import { ListingId } from "../../domain/models/listing"
import type { ListingDetail } from "../../domain/models/listing-detail"
import type { ListingFileNotFound } from "../../domain/models/listing-file-not-found"
import {
	ListingFileId,
	ListingImageId,
	ListingImageKind,
	ListingImageNote,
} from "../../domain/models/listing-image"
import type { ListingImageNotFound } from "../../domain/models/listing-image-not-found"
import type { ListingNotFound } from "../../domain/models/listing-not-found"
import { Name } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import { ListingImageRepository } from "../../domain/repositories/listing-image-repository"
import { ListingRepository } from "../../domain/repositories/listing-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { checkListingFiles } from "./check-listing-files"
import { findListingImage } from "./find-listing-image"
import { getListing } from "./get-listing"
import { getListingDetail } from "./get-listing-detail"
import type { ListingDetailRepositories } from "./read-listing-details"

export const UpdateListingImageChanges = Schema.Struct({
	job: Schema.optionalKey(Name),
	kind: Schema.optionalKey(ListingImageKind),
	note: Schema.optionalKey(
		Schema.OptionFromNullOr(
			ListingImageNote.annotate({ description: "Omit to keep the note. Pass null to clear it." }),
		),
	),
	fileId: Schema.optionalKey(
		Schema.OptionFromNullOr(
			ListingFileId.annotate({
				description:
					"A file another image of the same product already holds. Pass null to mark the image as not made.",
			}),
		),
	),
})

export const UpdateListingImageInput = Schema.Struct({
	id: ListingId.annotate({ description: "The id of the listing, from ListListings." }),
	imageId: ListingImageId.annotate({ description: "The id of the image, from GetListing." }),
	...UpdateListingImageChanges.fields,
})
export type UpdateListingImageInput = typeof UpdateListingImageInput.Type

export const updateListingImage = (
	input: UpdateListingImageInput,
): Effect.Effect<
	ListingDetail,
	DbError | ListingNotFound | ListingImageNotFound | ListingFileNotFound,
	ListingRepository | ListingDetailRepositories | Transactor
> =>
	Effect.gen(function* () {
		const listings = yield* ListingRepository
		const listingImages = yield* ListingImageRepository
		const transactor = yield* Transactor
		const store = Effect.gen(function* () {
			yield* listings.lock()

			const listing = yield* getListing(input.id)
			const image = yield* findListingImage(input.id, input.imageId)

			yield* checkListingFiles(listing, Option.toArray(input.fileId ?? Option.none()))
			yield* listingImages.update(image.id, Struct.omit(input, ["id", "imageId"]))
			yield* listingImages.removeUnusedFiles(listing.productId)
		})

		yield* transactor.run(store)

		return yield* getListingDetail(input.id)
	}).pipe(Effect.withSpan("updateListingImage", { attributes: { "listing.id": input.id } }))
