import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { addListingImages } from "../../application/use-case/add-listing-images"
import { copyListingContent } from "../../application/use-case/copy-listing-content"
import { createListing } from "../../application/use-case/create-listing"
import { getListingDetail } from "../../application/use-case/get-listing-detail"
import { getListingImageFile } from "../../application/use-case/get-listing-image-file"
import { listListings } from "../../application/use-case/list-listings"
import { markListingUpdated } from "../../application/use-case/mark-listing-updated"
import { putListingImageFile } from "../../application/use-case/put-listing-image-file"
import { removeListingImage } from "../../application/use-case/remove-listing-image"
import { reorderListingImages } from "../../application/use-case/reorder-listing-images"
import { updateListing } from "../../application/use-case/update-listing"
import { updateListingImage } from "../../application/use-case/update-listing-image"
import { maxListingFileBytes } from "../../domain/models/listing-image"
import { Api } from "./api"
import { httpFailure } from "./http-failure"
import { pictureResponse, readPicture } from "./picture-body"

export const ListingsHandlersLive = HttpApiBuilder.group(Api, "listings", (handlers) =>
	handlers
		.handle("listListings", ({ query }) => listListings(query).pipe(Effect.mapError(httpFailure)))
		.handle("getListing", ({ params }) =>
			getListingDetail(params.id).pipe(Effect.mapError(httpFailure)),
		)
		.handle("createListing", ({ payload }) =>
			createListing(payload).pipe(Effect.mapError(httpFailure)),
		)
		.handle("updateListing", ({ params, payload }) =>
			updateListing({ ...params, ...payload }).pipe(Effect.mapError(httpFailure)),
		)
		.handle("copyListingContent", ({ params, payload }) =>
			copyListingContent({ ...params, ...payload }).pipe(Effect.mapError(httpFailure)),
		)
		.handle("markListingUpdated", ({ params }) =>
			markListingUpdated(params).pipe(Effect.mapError(httpFailure)),
		)
		.handle("addListingImages", ({ params, payload }) =>
			addListingImages({ ...params, ...payload }).pipe(Effect.mapError(httpFailure)),
		)
		.handle("reorderListingImages", ({ params, payload }) =>
			reorderListingImages({ ...params, ...payload }).pipe(Effect.mapError(httpFailure)),
		)
		.handle("updateListingImage", ({ params, payload }) =>
			updateListingImage({ ...params, ...payload }).pipe(Effect.mapError(httpFailure)),
		)
		.handle("removeListingImage", ({ params }) =>
			removeListingImage(params).pipe(Effect.mapError(httpFailure)),
		)
		.handle("getListingImageFile", ({ params }) =>
			getListingImageFile(params).pipe(Effect.map(pictureResponse), Effect.mapError(httpFailure)),
		)
		.handleRaw("putListingImageFile", ({ params, request }) =>
			readPicture(request, maxListingFileBytes).pipe(
				Effect.flatMap((bytes) => putListingImageFile({ ...params, bytes })),
				Effect.mapError(httpFailure),
			),
		),
)
