import { Effect } from "effect"
import type { ListingId } from "../../domain/models/listing"
import type { ListingNotFound } from "../../domain/models/listing-not-found"
import { ListingNotReady } from "../../domain/models/listing-not-ready"
import type { DbError } from "../../domain/repositories/db-error"
import { ListingRepository } from "../../domain/repositories/listing-repository"
import { shopTextOf } from "../../domain/services/describe-listing"
import { getListingDetail } from "./get-listing-detail"
import type { ListingDetailRepositories } from "./read-listing-details"

// Runs after the listing's changes are written and inside their transaction, so a refusal undoes them.
export const putListingLive = (
	id: ListingId,
): Effect.Effect<
	void,
	DbError | ListingNotFound | ListingNotReady,
	ListingRepository | ListingDetailRepositories
> =>
	Effect.gen(function* () {
		const listings = yield* ListingRepository
		const listing = yield* getListingDetail(id)
		const blocking = listing.findings.filter((finding) => finding.blocksLive)

		if (blocking.length > 0) {
			return yield* new ListingNotReady({ id, findings: blocking })
		}

		yield* listings.keepShopText(id, shopTextOf(listing, listing.sizes))
	}).pipe(Effect.withSpan("putListingLive", { attributes: { "listing.id": id } }))
