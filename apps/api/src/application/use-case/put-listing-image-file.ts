import { Effect, Option, Schema } from "effect"
import { PictureType } from "../../domain/models/design-picture"
import { ListingId } from "../../domain/models/listing"
import type { ListingDetail } from "../../domain/models/listing-detail"
import {
	ListingFileBytes,
	ListingFileId,
	ListingImageId,
	maxListingFileBytes,
} from "../../domain/models/listing-image"
import type { ListingImageNotFound } from "../../domain/models/listing-image-not-found"
import type { ListingNotFound } from "../../domain/models/listing-not-found"
import { PictureTooLarge } from "../../domain/models/picture-too-large"
import { UnsupportedPicture } from "../../domain/models/unsupported-picture"
import type { DbError } from "../../domain/repositories/db-error"
import { ListingImageRepository } from "../../domain/repositories/listing-image-repository"
import { ListingRepository } from "../../domain/repositories/listing-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { IdGenerator } from "../../domain/services/id-generator"
import { pictureType } from "../../domain/services/picture-type"
import { findListingImage } from "./find-listing-image"
import { getListing } from "./get-listing"
import { getListingDetail } from "./get-listing-detail"
import type { ListingDetailRepositories } from "./read-listing-details"

export const PutListingImageFileInput = Schema.Struct({
	id: ListingId,
	imageId: ListingImageId,
	bytes: Schema.Uint8Array,
})
export type PutListingImageFileInput = typeof PutListingImageFileInput.Type

export const putListingImageFile = (
	input: PutListingImageFileInput,
): Effect.Effect<
	ListingDetail,
	DbError | ListingNotFound | ListingImageNotFound | PictureTooLarge | UnsupportedPicture,
	ListingRepository | ListingDetailRepositories | Transactor | IdGenerator
> =>
	Effect.gen(function* () {
		const listings = yield* ListingRepository
		const listingImages = yield* ListingImageRepository
		const transactor = yield* Transactor
		const ids = yield* IdGenerator
		const { bytes } = input

		if (bytes.length > maxListingFileBytes) {
			return yield* new PictureTooLarge({ maxBytes: maxListingFileBytes })
		}

		const contentType = pictureType(bytes)

		if (Option.isNone(contentType)) {
			return yield* new UnsupportedPicture({ supported: PictureType.literals })
		}

		const id = ListingFileId.make(yield* ids.nextId())
		const store = Effect.gen(function* () {
			yield* listings.lock()

			const listing = yield* getListing(input.id)
			const image = yield* findListingImage(input.id, input.imageId)
			const fileId = yield* listingImages.storeFile(
				new ListingFileBytes({
					id,
					productId: listing.productId,
					contentType: contentType.value,
					bytes,
				}),
			)

			yield* listingImages.update(image.id, { fileId: Option.some(fileId) })
			yield* listingImages.removeUnusedFiles(listing.productId)
		})

		yield* transactor.run(store)

		return yield* getListingDetail(input.id)
	}).pipe(Effect.withSpan("putListingImageFile", { attributes: { "listing.id": input.id } }))
