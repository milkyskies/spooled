import { Effect, Schema } from "effect"
import { type ListingRecord, ListingStatus } from "../../domain/models/listing"
import { PlatformKey } from "../../domain/models/platform"
import type { ProductNotFound } from "../../domain/models/product-not-found"
import { Sku } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import { ListingRepository } from "../../domain/repositories/listing-repository"
import type { ProductRepository } from "../../domain/repositories/product-repository"
import { getProductBySku } from "./get-product-by-sku"

export const ListListingsInput = Schema.Struct({
	platform: Schema.optionalKey(PlatformKey),
	productSku: Schema.optionalKey(Sku),
	status: Schema.optionalKey(ListingStatus),
})
export type ListListingsInput = typeof ListListingsInput.Type

export const listListings = (
	input: ListListingsInput,
): Effect.Effect<
	ReadonlyArray<ListingRecord>,
	DbError | ProductNotFound,
	ProductRepository | ListingRepository
> =>
	Effect.gen(function* () {
		const listings = yield* ListingRepository
		const { productSku, ...filter } = input

		if (productSku === undefined) return yield* listings.findAll(filter)

		const product = yield* getProductBySku(productSku)

		return yield* listings.findAll({ ...filter, productId: product.id })
	}).pipe(Effect.withSpan("listListings"))
