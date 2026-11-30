import { Effect, Schema } from "effect"
import { ListingId } from "../../domain/models/listing"
import type { ListingDetail } from "../../domain/models/listing-detail"
import type { ListingNotFound } from "../../domain/models/listing-not-found"
import { ListingNotLive } from "../../domain/models/listing-not-live"
import type { DbError } from "../../domain/repositories/db-error"
import { ListingRepository } from "../../domain/repositories/listing-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { shopTextOf } from "../../domain/services/describe-listing"
import { getListingDetail } from "./get-listing-detail"
import type { ListingDetailRepositories } from "./read-listing-details"

export const MarkListingUpdatedInput = Schema.Struct({
	id: ListingId.annotate({ description: "The id of the listing, from ListListings." }),
})
export type MarkListingUpdatedInput = typeof MarkListingUpdatedInput.Type

export const markListingUpdated = (
	input: MarkListingUpdatedInput,
): Effect.Effect<
	ListingDetail,
	DbError | ListingNotFound | ListingNotLive,
	ListingRepository | ListingDetailRepositories | Transactor
> =>
	Effect.gen(function* () {
		const listings = yield* ListingRepository
		const transactor = yield* Transactor
		const keep = Effect.gen(function* () {
			yield* listings.lock()

			const listing = yield* getListingDetail(input.id)

			if (listing.status !== "live") {
				return yield* new ListingNotLive({ id: input.id, status: listing.status })
			}

			yield* listings.keepShopText(input.id, shopTextOf(listing, listing.sizes))
		})

		yield* transactor.run(keep)

		return yield* getListingDetail(input.id)
	}).pipe(Effect.withSpan("markListingUpdated", { attributes: { "listing.id": input.id } }))
