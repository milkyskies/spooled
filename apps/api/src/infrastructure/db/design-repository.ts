import { asc, eq, getColumns, sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Layer, Option } from "effect"
import { Design } from "../../domain/models/design"
import type { Slug } from "../../domain/models/values"
import {
	type DesignPatch,
	DesignRepository,
	type NewDesign,
} from "../../domain/repositories/design-repository"
import { rowReaders, wrapDbError } from "./query"
import { designPictureTable, designTable } from "./schema"

const designs = rowReaders(Design)

export const DesignRepositoryLive = Layer.effect(
	DesignRepository,
	Effect.gen(function* () {
		const db = yield* makeWithDefaults()

		// The picture's bytes stay out of the selection, so a read of every design stays small.
		const selectDesigns = () =>
			db
				.select({
					...getColumns(designTable),
					pictureUpdatedAt: designPictureTable.updatedAt,
				})
				.from(designTable)
				.leftJoin(designPictureTable, eq(designPictureTable.designId, designTable.id))

		const findAll = () => designs.many(selectDesigns().orderBy(asc(designTable.slug)))

		const findBySlug = (slug: Slug) =>
			designs.first(selectDesigns().where(eq(designTable.slug, slug)))

		const insert = (design: NewDesign) =>
			Effect.gen(function* () {
				const inserted = yield* wrapDbError(
					db
						.insert(designTable)
						.values({
							...design,
							nextStep: Option.getOrNull(design.nextStep),
							notes: Option.getOrNull(design.notes),
						})
						.onConflictDoNothing({ target: designTable.slug })
						.returning({ id: designTable.id }),
				)

				return inserted.length === 0 ? Option.none() : yield* findBySlug(design.slug)
			})

		// Drizzle leaves a column untouched when its value is undefined.
		const update = (slug: Slug, patch: DesignPatch) =>
			Effect.gen(function* () {
				yield* wrapDbError(
					db
						.update(designTable)
						.set({
							name: patch.name,
							status: patch.status,
							nextStep: patch.nextStep && Option.getOrNull(patch.nextStep),
							notes: patch.notes && Option.getOrNull(patch.notes),
							updatedAt: sql`now()`,
						})
						.where(eq(designTable.slug, slug)),
				)

				return yield* findBySlug(slug)
			})

		return DesignRepository.of({ findAll, findBySlug, insert, update })
	}),
)
