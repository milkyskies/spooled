import { Effect, Option, Schema } from "effect"
import {
	type CompetitorSnapshot,
	CompetitorSnapshotId,
} from "../../domain/models/competitor-snapshot"
import { CompetitorSnapshotNotFound } from "../../domain/models/competitor-snapshot-not-found"
import { CompetitorSnapshotRepository } from "../../domain/repositories/competitor-snapshot-repository"
import type { DbError } from "../../domain/repositories/db-error"

export const DeleteCompetitorSnapshotInput = Schema.Struct({
	id: CompetitorSnapshotId,
})
export type DeleteCompetitorSnapshotInput = typeof DeleteCompetitorSnapshotInput.Type

export const deleteCompetitorSnapshot = (
	input: DeleteCompetitorSnapshotInput,
): Effect.Effect<
	CompetitorSnapshot,
	DbError | CompetitorSnapshotNotFound,
	CompetitorSnapshotRepository
> =>
	Effect.gen(function* () {
		const snapshots = yield* CompetitorSnapshotRepository
		const removed = yield* snapshots.remove(input.id)

		if (Option.isNone(removed)) {
			return yield* new CompetitorSnapshotNotFound({ id: input.id })
		}

		return removed.value
	}).pipe(
		Effect.withSpan("deleteCompetitorSnapshot", {
			attributes: { "competitor_snapshot.id": input.id },
		}),
	)
