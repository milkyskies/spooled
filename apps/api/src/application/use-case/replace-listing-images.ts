import { Effect, Option } from "effect"
import type { ListingId } from "../../domain/models/listing"
import { ListingImageId } from "../../domain/models/listing-image"
import type { DbError } from "../../domain/repositories/db-error"
import { ListingImageRepository } from "../../domain/repositories/listing-image-repository"
import { IdGenerator } from "../../domain/services/id-generator"

// Both listings sell the same product, so the copies show the stored files and no bytes are stored again.
export const replaceListingImages = (
	listingId: ListingId,
	fromListingId: ListingId,
): Effect.Effect<void, DbError, ListingImageRepository | IdGenerator> =>
	Effect.gen(function* () {
		const listingImages = yield* ListingImageRepository
		const ids = yield* IdGenerator
		const originals = yield* listingImages.findByListings([fromListingId])
		const copies = yield* Effect.forEach(originals, (image) =>
			Effect.map(ids.nextId(), (id) => ({
				id: ListingImageId.make(id),
				job: image.job,
				kind: image.kind,
				note: image.note,
				fileId: Option.map(image.file, (file) => file.id),
			})),
		)

		yield* listingImages.removeAll(listingId)
		yield* listingImages.append(listingId, copies)
	}).pipe(Effect.withSpan("replaceListingImages", { attributes: { "listing.id": listingId } }))
