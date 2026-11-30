import { Effect, Schema } from "effect"
import { ListingStatus } from "../../domain/models/listing"
import type { ListingDetail } from "../../domain/models/listing-detail"
import { PlatformKey } from "../../domain/models/platform"
import type { ProductNotFound } from "../../domain/models/product-not-found"
import { Sku } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import { ListingRepository } from "../../domain/repositories/listing-repository"
import type { ProductRepository } from "../../domain/repositories/product-repository"
import { getProductBySku } from "./get-product-by-sku"
import { type ListingDetailRepositories, readListingDetails } from "./read-listing-details"

export const ListListingsInput = Schema.Struct({
	platform: Schema.optionalKey(PlatformKey),
	productSku: Schema.optionalKey(Sku),
	status: Schema.optionalKey(ListingStatus),
})
export type ListListingsInput = typeof ListListingsInput.Type

export const listListings = (
	input: ListListingsInput,
): Effect.Effect<
	ReadonlyArray<ListingDetail>,
	DbError | ProductNotFound,
	ProductRepository | ListingRepository | ListingDetailRepositories
> =>
	Effect.gen(function* () {
		const listings = yield* ListingRepository
		const { productSku, ...filter } = input

		if (productSku === undefined) return yield* readListingDetails(yield* listings.findAll(filter))

		const product = yield* getProductBySku(productSku)
		const found = yield* listings.findAll({ ...filter, productId: product.id })

		return yield* readListingDetails(found)
	}).pipe(Effect.withSpan("listListings"))
