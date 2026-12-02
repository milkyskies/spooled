import { DateTime, Effect, Option, Schema } from "effect"
import {
	CompetitorSnapshot,
	CompetitorSnapshotId,
	SnapshotImageUrls,
} from "../../domain/models/competitor-snapshot"
import { ListingId, ListingUrl } from "../../domain/models/listing"
import type { ListingNotFound } from "../../domain/models/listing-not-found"
import { Moment, Name, Yen } from "../../domain/models/values"
import { CompetitorSnapshotRepository } from "../../domain/repositories/competitor-snapshot-repository"
import type { DbError } from "../../domain/repositories/db-error"
import type { ListingRepository } from "../../domain/repositories/listing-repository"
import { CurrentActor } from "../../domain/services/current-actor"
import { IdGenerator } from "../../domain/services/id-generator"
import { getListing } from "./get-listing"

export const SaveCompetitorSnapshotDetails = Schema.Struct({
	shopName: Name.annotate({ description: "The competitor's shop name on the marketplace." }),
	url: ListingUrl.annotate({
		description:
			"The web address of the competitor's listing. Snapshots with the same address make one history.",
	}),
	title: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(500)).annotate({
		description: "The title as the page showed it.",
	}),
	priceYen: Yen.annotate({ description: "The price the page showed, in yen, without shipping." }),
	imageUrls: Schema.OptionFromOptionalNullOr(SnapshotImageUrls),
	takenAt: Schema.OptionFromOptionalNullOr(
		Moment.annotate({
			description: "When the page looked like this. Leaving it out means now.",
		}),
	),
	note: Schema.OptionFromOptionalNullOr(
		Schema.String.annotate({ description: "Anything worth knowing, such as sold out or on sale." }),
	),
})
export const SaveCompetitorSnapshotInput = Schema.Struct({
	listingId: ListingId.annotate({
		description: "The id of our own listing the competitor is compared with, from ListListings.",
	}),
	...SaveCompetitorSnapshotDetails.fields,
})
export type SaveCompetitorSnapshotInput = typeof SaveCompetitorSnapshotInput.Type

// The page is never fetched here. Whoever saves a snapshot reads the page and sends what it showed.
export const saveCompetitorSnapshot = (
	input: SaveCompetitorSnapshotInput,
): Effect.Effect<
	CompetitorSnapshot,
	DbError | ListingNotFound,
	ListingRepository | CompetitorSnapshotRepository | IdGenerator
> =>
	Effect.gen(function* () {
		const snapshots = yield* CompetitorSnapshotRepository
		const ids = yield* IdGenerator
		const actor = yield* CurrentActor
		const now = DateTime.toDateUtc(yield* DateTime.now)

		yield* getListing(input.listingId)

		const snapshot = CompetitorSnapshot.make({
			id: CompetitorSnapshotId.make(yield* ids.nextId()),
			listingId: input.listingId,
			shopName: input.shopName,
			url: input.url,
			title: input.title,
			priceYen: input.priceYen,
			imageUrls: Option.getOrElse(input.imageUrls, () => []),
			takenAt: Option.getOrElse(input.takenAt, () => now),
			note: input.note,
			savedBy: actor.name,
			createdAt: now,
			updatedAt: now,
		})

		yield* snapshots.insert(snapshot)

		return snapshot
	}).pipe(
		Effect.withSpan("saveCompetitorSnapshot", {
			attributes: { "listing.id": input.listingId },
		}),
	)
