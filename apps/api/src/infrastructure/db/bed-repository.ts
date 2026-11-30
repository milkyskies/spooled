import { asc, eq, sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Layer, Option } from "effect"
import { Bed } from "../../domain/models/bed"
import { DuplicateBedKey } from "../../domain/models/duplicate-bed-key"
import type { BedKey } from "../../domain/models/values"
import { WorkshopItemNotFound } from "../../domain/models/workshop-item-not-found"
import {
	type BedPatch,
	BedRepository,
	type BedWriteError,
	type NewBed,
} from "../../domain/repositories/bed-repository"
import { DbError } from "../../domain/repositories/db-error"
import { rowReaders, violatedConstraint } from "./query"
import { bedKeyConstraint, bedTable, bedWorkshopItemKey } from "./schema"

const beds = rowReaders(Bed)

const toWriteError =
	(values: BedPatch) =>
	(error: DbError): BedWriteError => {
		const workshopItemId = values.workshopItemId ?? Option.none()

		return Option.contains(violatedConstraint(error), bedWorkshopItemKey) &&
			Option.isSome(workshopItemId)
			? new WorkshopItemNotFound({ id: workshopItemId.value })
			: error
	}

const toInsertError =
	(bed: NewBed) =>
	(error: DbError): BedWriteError | DuplicateBedKey =>
		Option.contains(violatedConstraint(error), bedKeyConstraint)
			? new DuplicateBedKey({ key: bed.key })
			: toWriteError(bed)(error)

export const BedRepositoryLive = Layer.effect(
	BedRepository,
	Effect.gen(function* () {
		const db = yield* makeWithDefaults()

		const findAll = () =>
			beds.many(
				db
					.select()
					.from(bedTable)
					.orderBy(sql`${bedTable.retiredAt} is not null`, asc(bedTable.key)),
			)

		const findByKey = (key: BedKey) =>
			beds.first(db.select().from(bedTable).where(eq(bedTable.key, key)))

		const insert = (bed: NewBed) =>
			Effect.gen(function* () {
				const inserted = yield* beds
					.first(
						db
							.insert(bedTable)
							.values({
								...bed,
								reportedId: Option.getOrNull(bed.reportedId),
								workshopItemId: Option.getOrNull(bed.workshopItemId),
								notes: Option.getOrNull(bed.notes),
							})
							.returning(),
					)
					.pipe(Effect.mapError(toInsertError(bed)))

				if (Option.isNone(inserted)) {
					return yield* new DbError({ cause: "the insert returned no bed" })
				}

				return inserted.value
			})

		// Drizzle leaves a column untouched when its value is undefined.
		const update = (key: BedKey, patch: BedPatch) =>
			beds
				.first(
					db
						.update(bedTable)
						.set({
							name: patch.name,
							bedType: patch.bedType,
							reportedId: patch.reportedId && Option.getOrNull(patch.reportedId),
							workshopItemId: patch.workshopItemId && Option.getOrNull(patch.workshopItemId),
							notes: patch.notes && Option.getOrNull(patch.notes),
							retiredAt: patch.retiredAt && Option.getOrNull(patch.retiredAt),
							updatedAt: sql`now()`,
						})
						.where(eq(bedTable.key, key))
						.returning(),
				)
				.pipe(Effect.mapError(toWriteError(patch)))

		return BedRepository.of({ findAll, findByKey, insert, update })
	}),
)
