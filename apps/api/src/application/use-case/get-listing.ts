import { Effect, Option } from "effect"
import type { ListingId, ListingRecord } from "../../domain/models/listing"
import { ListingNotFound } from "../../domain/models/listing-not-found"
import type { DbError } from "../../domain/repositories/db-error"
import { ListingRepository } from "../../domain/repositories/listing-repository"

export const getListing = (
	id: ListingId,
): Effect.Effect<ListingRecord, DbError | ListingNotFound, ListingRepository> =>
	Effect.gen(function* () {
		const listings = yield* ListingRepository
		const found = yield* listings.findById(id)

		if (Option.isNone(found)) {
			return yield* new ListingNotFound({ id })
		}

		return found.value
	}).pipe(Effect.withSpan("getListing", { attributes: { "listing.id": id } }))
