import { Array as Arr, Effect, Schema } from "effect"
import { ListingId } from "../../domain/models/listing"
import type { ListingDetail } from "../../domain/models/listing-detail"
import type { ListingFileNotFound } from "../../domain/models/listing-file-not-found"
import {
	ListingFileId,
	ListingImageId,
	ListingImageKind,
	ListingImageNote,
} from "../../domain/models/listing-image"
import type { ListingNotFound } from "../../domain/models/listing-not-found"
import { Name } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import { ListingImageRepository } from "../../domain/repositories/listing-image-repository"
import { ListingRepository } from "../../domain/repositories/listing-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { IdGenerator } from "../../domain/services/id-generator"
import { checkListingFiles } from "./check-listing-files"
import { getListing } from "./get-listing"
import { getListingDetail } from "./get-listing-detail"
import type { ListingDetailRepositories } from "./read-listing-details"

const AddedListingImage = Schema.Struct({
	job: Name.annotate({ description: "What the image is for, such as Hero or Size drawing." }),
	kind: ListingImageKind,
	note: Schema.OptionFromOptionalNullOr(
		ListingImageNote.annotate({ description: "What is in the way, such as Needs the print." }),
	),
	fileId: Schema.OptionFromOptionalNullOr(
		ListingFileId.annotate({
			description:
				"A file another image of the same product already holds. Omit it for an image that is not made yet.",
		}),
	),
})

export const AddListingImagesDetails = Schema.Struct({
	images: Schema.Array(AddedListingImage)
		.check(Schema.isMinLength(1), Schema.isMaxLength(50))
		.annotate({ description: "The images in order, placed after those the listing has." }),
})

export const AddListingImagesInput = Schema.Struct({
	id: ListingId.annotate({ description: "The id of the listing, from ListListings." }),
	...AddListingImagesDetails.fields,
})
export type AddListingImagesInput = typeof AddListingImagesInput.Type

export const addListingImages = (
	input: AddListingImagesInput,
): Effect.Effect<
	ListingDetail,
	DbError | ListingNotFound | ListingFileNotFound,
	ListingRepository | ListingDetailRepositories | Transactor | IdGenerator
> =>
	Effect.gen(function* () {
		const listings = yield* ListingRepository
		const listingImages = yield* ListingImageRepository
		const transactor = yield* Transactor
		const ids = yield* IdGenerator
		const images = yield* Effect.forEach(input.images, (image) =>
			Effect.map(ids.nextId(), (id) => ({ ...image, id: ListingImageId.make(id) })),
		)
		const add = Effect.gen(function* () {
			yield* listings.lock()

			const listing = yield* getListing(input.id)

			yield* checkListingFiles(listing, Arr.getSomes(images.map((image) => image.fileId)))
			yield* listingImages.append(input.id, images)
		})

		yield* transactor.run(add)

		return yield* getListingDetail(input.id)
	}).pipe(Effect.withSpan("addListingImages", { attributes: { "listing.id": input.id } }))
