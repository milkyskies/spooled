import { Context, type Effect, type Option } from "effect"
import type { ListingId } from "../models/listing"
import type {
	ListingFileBytes,
	ListingFileId,
	ListingImage,
	ListingImageId,
	ListingImageRecord,
} from "../models/listing-image"
import type { ProductId } from "../models/product"
import type { DbError } from "./db-error"

export type NewListingImage = Pick<ListingImage, "id" | "job" | "kind" | "note"> & {
	readonly fileId: Option.Option<ListingFileId>
}

// An absent key keeps the stored value.
export type ListingImagePatch = Partial<Omit<NewListingImage, "id">>

export class ListingImageRepository extends Context.Service<
	ListingImageRepository,
	{
		// Each listing's images are in the listing's own order.
		readonly findByListings: (
			listingIds: ReadonlyArray<ListingId>,
		) => Effect.Effect<ReadonlyArray<ListingImageRecord>, DbError>
		readonly findFileIds: (
			productId: ProductId,
		) => Effect.Effect<ReadonlyArray<ListingFileId>, DbError>
		readonly findFile: (
			fileId: ListingFileId,
		) => Effect.Effect<Option.Option<ListingFileBytes>, DbError>
		// Answers with the stored file's id when the product already holds the same bytes.
		readonly storeFile: (file: ListingFileBytes) => Effect.Effect<ListingFileId, DbError>
		readonly removeUnusedFiles: (productId: ProductId) => Effect.Effect<void, DbError>
		// Places the images after those the listing already has.
		readonly append: (
			listingId: ListingId,
			images: ReadonlyArray<NewListingImage>,
		) => Effect.Effect<void, DbError>
		readonly update: (id: ListingImageId, patch: ListingImagePatch) => Effect.Effect<void, DbError>
		readonly setOrder: (ids: ReadonlyArray<ListingImageId>) => Effect.Effect<void, DbError>
		readonly remove: (id: ListingImageId) => Effect.Effect<void, DbError>
		readonly removeAll: (listingId: ListingId) => Effect.Effect<void, DbError>
	}
>()("ListingImageRepository") {}
