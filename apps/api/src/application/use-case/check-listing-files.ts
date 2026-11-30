import { Effect } from "effect"
import type { ListingRecord } from "../../domain/models/listing"
import { ListingFileNotFound } from "../../domain/models/listing-file-not-found"
import type { ListingFileId } from "../../domain/models/listing-image"
import type { DbError } from "../../domain/repositories/db-error"
import { ListingImageRepository } from "../../domain/repositories/listing-image-repository"

// A listing shows only its own product's files, so a file is never removed while another product shows it.
export const checkListingFiles = (
	listing: ListingRecord,
	fileIds: ReadonlyArray<ListingFileId>,
): Effect.Effect<void, DbError | ListingFileNotFound, ListingImageRepository> =>
	Effect.gen(function* () {
		const listingImages = yield* ListingImageRepository

		if (fileIds.length === 0) return

		const stored = new Set(yield* listingImages.findFileIds(listing.productId))
		const missing = fileIds.find((fileId) => !stored.has(fileId))

		if (missing !== undefined) {
			return yield* new ListingFileNotFound({ fileId: missing, sku: listing.productSku })
		}
	}).pipe(Effect.withSpan("checkListingFiles", { attributes: { "listing.id": listing.id } }))
