import { Effect, Schema } from "effect"
import type { CompetitorSnapshot } from "../../domain/models/competitor-snapshot"
import { ListingId } from "../../domain/models/listing"
import type { ListingNotFound } from "../../domain/models/listing-not-found"
import { CompetitorSnapshotRepository } from "../../domain/repositories/competitor-snapshot-repository"
import type { DbError } from "../../domain/repositories/db-error"
import type { ListingRepository } from "../../domain/repositories/listing-repository"
import { getListing } from "./get-listing"

export const ListCompetitorSnapshotsInput = Schema.Struct({
	listingId: ListingId.annotate({ description: "The id of our listing, from ListListings." }),
})
export type ListCompetitorSnapshotsInput = typeof ListCompetitorSnapshotsInput.Type

export const listCompetitorSnapshots = (
	input: ListCompetitorSnapshotsInput,
): Effect.Effect<
	ReadonlyArray<CompetitorSnapshot>,
	DbError | ListingNotFound,
	ListingRepository | CompetitorSnapshotRepository
> =>
	Effect.gen(function* () {
		const snapshots = yield* CompetitorSnapshotRepository

		yield* getListing(input.listingId)

		return yield* snapshots.findByListing(input.listingId)
	}).pipe(
		Effect.withSpan("listCompetitorSnapshots", {
			attributes: { "listing.id": input.listingId },
		}),
	)
