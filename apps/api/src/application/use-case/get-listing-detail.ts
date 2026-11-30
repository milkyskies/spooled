import { Effect, Schema } from "effect"
import { ListingId } from "../../domain/models/listing"
import type { ListingDetail } from "../../domain/models/listing-detail"
import { ListingNotFound } from "../../domain/models/listing-not-found"
import type { DbError } from "../../domain/repositories/db-error"
import type { ListingRepository } from "../../domain/repositories/listing-repository"
import { getListing } from "./get-listing"
import { type ListingDetailRepositories, readListingDetails } from "./read-listing-details"

export const GetListingInput = Schema.Struct({
	id: ListingId.annotate({ description: "The id of the listing, from ListListings." }),
})

export const getListingDetail = (
	id: ListingId,
): Effect.Effect<
	ListingDetail,
	DbError | ListingNotFound,
	ListingRepository | ListingDetailRepositories
> =>
	Effect.gen(function* () {
		const listing = yield* getListing(id)
		const [detail] = yield* readListingDetails([listing])

		if (detail === undefined) {
			return yield* new ListingNotFound({ id })
		}

		return detail
	}).pipe(Effect.withSpan("getListingDetail", { attributes: { "listing.id": id } }))
