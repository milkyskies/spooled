import { Schema } from "effect"
import { PictureType } from "./design-picture"
import { ListingId } from "./listing"
import { ProductId } from "./product"
import { Name, NonBlankText } from "./values"

export const ListingImageId = Schema.String.check(Schema.isUUID()).pipe(
	Schema.brand("ListingImageId"),
)
export type ListingImageId = typeof ListingImageId.Type

export const ListingFileId = Schema.String.check(Schema.isUUID()).pipe(
	Schema.brand("ListingFileId"),
)
export type ListingFileId = typeof ListingFileId.Type

export const ListingImageKind = Schema.Literals(["render", "photo", "drawing", "card"])
export type ListingImageKind = typeof ListingImageKind.Type

export const ListingImageNote = NonBlankText.check(Schema.isMaxLength(1000))

export const maxListingFileBytes = 5 * 1024 * 1024

// One stored file of a product. Any number of images in the product's listings can show it.
export const ListingFile = Schema.Struct({
	id: ListingFileId,
	contentType: PictureType,
	byteCount: Schema.Int,
})
export type ListingFile = typeof ListingFile.Type

export class ListingFileBytes extends Schema.Class<ListingFileBytes>("ListingFileBytes")({
	id: ListingFileId,
	productId: ProductId,
	contentType: PictureType,
	bytes: Schema.Uint8Array,
}) {}

export const ListingImage = Schema.Struct({
	id: ListingImageId,
	job: Name,
	kind: ListingImageKind,
	note: Schema.OptionFromNullOr(ListingImageNote),
	// Null means the image is not made yet.
	file: Schema.OptionFromNullOr(ListingFile),
	createdAt: Schema.Date,
	updatedAt: Schema.Date,
})
export type ListingImage = typeof ListingImage.Type

export const ListingImageRecord = Schema.Struct({ listingId: ListingId, ...ListingImage.fields })
export type ListingImageRecord = typeof ListingImageRecord.Type
