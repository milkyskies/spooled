import { desc, eq } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Layer, Schema } from "effect"
import {
	CompetitorSnapshot,
	type CompetitorSnapshotId,
} from "../../domain/models/competitor-snapshot"
import type { ListingId } from "../../domain/models/listing"
import { CompetitorSnapshotRepository } from "../../domain/repositories/competitor-snapshot-repository"
import { rowReaders, wrapDbError } from "./query"
import { competitorSnapshotTable } from "./schema"

const snapshots = rowReaders(CompetitorSnapshot)
const encode = Schema.encodeEffect(CompetitorSnapshot)

export const CompetitorSnapshotRepositoryLive = Layer.effect(
	CompetitorSnapshotRepository,
	Effect.gen(function* () {
		const db = yield* makeWithDefaults()

		const findByListing = (listingId: ListingId) =>
			snapshots.many(
				db
					.select()
					.from(competitorSnapshotTable)
					.where(eq(competitorSnapshotTable.listingId, listingId))
					.orderBy(desc(competitorSnapshotTable.takenAt), desc(competitorSnapshotTable.id)),
			)

		const insert = (snapshot: CompetitorSnapshot) =>
			wrapDbError(
				encode(snapshot).pipe(
					Effect.flatMap((row) =>
						db.insert(competitorSnapshotTable).values({ ...row, imageUrls: [...row.imageUrls] }),
					),
					Effect.asVoid,
				),
			)

		const remove = (id: CompetitorSnapshotId) =>
			snapshots.first(
				db.delete(competitorSnapshotTable).where(eq(competitorSnapshotTable.id, id)).returning(),
			)

		return CompetitorSnapshotRepository.of({ findByListing, insert, remove })
	}),
)
