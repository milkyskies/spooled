import { Effect, Schema } from "effect"
import { Tool, Toolkit } from "effect/ai"
import {
	AddListingImagesInput,
	addListingImages,
} from "../../application/use-case/add-listing-images"
import {
	CopyListingContentInput,
	copyListingContent,
} from "../../application/use-case/copy-listing-content"
import { CreateListingInput, createListing } from "../../application/use-case/create-listing"
import { GetListingInput, getListingDetail } from "../../application/use-case/get-listing-detail"
import { ListListingsInput, listListings } from "../../application/use-case/list-listings"
import {
	MarkListingUpdatedInput,
	markListingUpdated,
} from "../../application/use-case/mark-listing-updated"
import {
	RemoveListingImageInput,
	removeListingImage,
} from "../../application/use-case/remove-listing-image"
import {
	ReorderListingImagesInput,
	reorderListingImages,
} from "../../application/use-case/reorder-listing-images"
import { UpdateListingInput, updateListing } from "../../application/use-case/update-listing"
import {
	UpdateListingImageInput,
	updateListingImage,
} from "../../application/use-case/update-listing-image"
import { ListingDetail } from "../../domain/models/listing-detail"
import { ListingFileNotFound } from "../../domain/models/listing-file-not-found"
import { ListingImageNotFound } from "../../domain/models/listing-image-not-found"
import { ListingImageOrderMismatch } from "../../domain/models/listing-image-order-mismatch"
import { ListingNotFound } from "../../domain/models/listing-not-found"
import { ListingNotLive } from "../../domain/models/listing-not-live"
import { ListingNotReady } from "../../domain/models/listing-not-ready"
import { ListingOfAnotherProduct } from "../../domain/models/listing-of-another-product"
import { ProductNotFound } from "../../domain/models/product-not-found"
import type { DesignSizeRepository } from "../../domain/repositories/design-size-repository"
import type { ListingImageRepository } from "../../domain/repositories/listing-image-repository"
import type { ListingRepository } from "../../domain/repositories/listing-repository"
import type { PlatformRepository } from "../../domain/repositories/platform-repository"
import type { PlatformRuleRepository } from "../../domain/repositories/platform-rule-repository"
import type { ProductRepository } from "../../domain/repositories/product-repository"
import type { Transactor } from "../../domain/repositories/transactor"
import type { IdGenerator } from "../../domain/services/id-generator"

const CreateListingTool = Tool.make("CreateListing", {
	description:
		"Record that one product, found by its SKU, is listed on one marketplace: the price in yen, the status (draft, live, paused, ended), the URL, the dates, the days it promises to ship within, and the texts the shop's form takes. Use the status draft for a listing that is not for sale yet. copyFromListingId starts it with the texts, tags and images of another listing of the same product. Going live is refused while a finding blocks it.",
	parameters: CreateListingInput,
	success: ListingDetail,
	failure: Schema.Union([
		ProductNotFound,
		ListingNotFound,
		ListingOfAnotherProduct,
		ListingNotReady,
	]),
})

const UpdateListingTool = Tool.make("UpdateListing", {
	description:
		"Record a change to a listing, found by its id from ListListings: a new price (kept in the price history), status, URL, dates, days to ship within, or a text. Only the fields you pass change. Saving a draft past a shop's rule is allowed. Moving it to live then is refused, and the refusal names each rule.",
	parameters: UpdateListingInput,
	success: ListingDetail,
	failure: Schema.Union([ListingNotFound, ListingNotReady]),
})

const ListListingsTool = Tool.make("ListListings", {
	description:
		"Read the recorded marketplace listings with their ids, product SKUs, platforms, prices, texts, images, findings and whether the shop shows an older text. Filter by platform, product SKU or status.",
	parameters: ListListingsInput,
	success: Schema.Struct({ listings: Schema.Array(ListingDetail) }),
	failure: ProductNotFound,
}).annotate(Tool.Readonly, true)

const GetListingTool = Tool.make("GetListing", {
	description:
		"Read one listing: its texts as written and with the sizes filled in, its images in order, the rules of its shop, the findings, and whether the shop shows an older text.",
	parameters: GetListingInput,
	success: ListingDetail,
	failure: ListingNotFound,
}).annotate(Tool.Readonly, true)

const CopyListingContentTool = Tool.make("CopyListingContent", {
	description:
		"Replace a listing's texts, tags and images with those of another listing of the same product. The price, status and dates stay.",
	parameters: CopyListingContentInput,
	success: ListingDetail,
	failure: Schema.Union([ListingNotFound, ListingOfAnotherProduct]),
})

const MarkListingUpdatedTool = Tool.make("MarkListingUpdated", {
	description:
		"Record that the shop now shows a live listing's current texts, so the listing is no longer out of date.",
	parameters: MarkListingUpdatedInput,
	success: ListingDetail,
	failure: Schema.Union([ListingNotFound, ListingNotLive]),
})

const AddListingImagesTool = Tool.make("AddListingImages", {
	description:
		"Add images to the end of a listing, each with its job, its kind (render, photo, drawing, card) and a note. An image without a file is not made yet. The bytes of a new file are sent over HTTP only.",
	parameters: AddListingImagesInput,
	success: ListingDetail,
	failure: Schema.Union([ListingNotFound, ListingFileNotFound]),
})

const UpdateListingImageTool = Tool.make("UpdateListingImage", {
	description:
		"Change one image of a listing: its job, kind, note, or which stored file of the product it shows.",
	parameters: UpdateListingImageInput,
	success: ListingDetail,
	failure: Schema.Union([ListingNotFound, ListingImageNotFound, ListingFileNotFound]),
})

const ReorderListingImagesTool = Tool.make("ReorderListingImages", {
	description: "Put every image of a listing in a new order.",
	parameters: ReorderListingImagesInput,
	success: ListingDetail,
	failure: Schema.Union([ListingNotFound, ListingImageOrderMismatch]),
})

const RemoveListingImageTool = Tool.make("RemoveListingImage", {
	description:
		"Remove one image from a listing. The other listings that show the same file keep it.",
	parameters: RemoveListingImageInput,
	success: ListingDetail,
	failure: Schema.Union([ListingNotFound, ListingImageNotFound]),
})

export const ListingsToolkit = Toolkit.make(
	CreateListingTool,
	UpdateListingTool,
	ListListingsTool,
	GetListingTool,
	CopyListingContentTool,
	MarkListingUpdatedTool,
	AddListingImagesTool,
	UpdateListingImageTool,
	ReorderListingImagesTool,
	RemoveListingImageTool,
)

export const ListingsToolHandlersLive = ListingsToolkit.toLayer(
	Effect.gen(function* () {
		const services = yield* Effect.context<
			| PlatformRepository
			| PlatformRuleRepository
			| ProductRepository
			| ListingRepository
			| ListingImageRepository
			| DesignSizeRepository
			| Transactor
			| IdGenerator
		>()

		return {
			CreateListing: (input) =>
				createListing(input).pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
			UpdateListing: (input) =>
				updateListing(input).pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
			ListListings: (input) =>
				listListings(input).pipe(
					Effect.map((listings) => ({ listings })),
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
			GetListing: (input) =>
				getListingDetail(input.id).pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
			CopyListingContent: (input) =>
				copyListingContent(input).pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
			MarkListingUpdated: (input) =>
				markListingUpdated(input).pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
			AddListingImages: (input) =>
				addListingImages(input).pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
			UpdateListingImage: (input) =>
				updateListingImage(input).pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
			ReorderListingImages: (input) =>
				reorderListingImages(input).pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
			RemoveListingImage: (input) =>
				removeListingImage(input).pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
		}
	}),
)
