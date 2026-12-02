import { Context, type Effect, type Option } from "effect"
import type { CompetitorSnapshot, CompetitorSnapshotId } from "../models/competitor-snapshot"
import type { ListingId } from "../models/listing"
import type { DbError } from "./db-error"

export class CompetitorSnapshotRepository extends Context.Service<
	CompetitorSnapshotRepository,
	{
		// Newest first.
		readonly findByListing: (
			listingId: ListingId,
		) => Effect.Effect<ReadonlyArray<CompetitorSnapshot>, DbError>
		readonly insert: (snapshot: CompetitorSnapshot) => Effect.Effect<void, DbError>
		// Returns the removed snapshot. None means no snapshot has the id.
		readonly remove: (
			id: CompetitorSnapshotId,
		) => Effect.Effect<Option.Option<CompetitorSnapshot>, DbError>
	}
>()("CompetitorSnapshotRepository") {}
