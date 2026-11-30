import { asc, eq, getColumns, isNull, sql } from "drizzle-orm"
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
import { designPictureTable, designTable, taskTable } from "./schema"

const designs = rowReaders(Design)

export const DesignRepositoryLive = Layer.effect(
	DesignRepository,
	Effect.gen(function* () {
		const db = yield* makeWithDefaults()

		// The picture's bytes stay out of the selection, so a read of every design stays small.
		const selectDesigns = () => {
			const openTasks = db
				.select({
					designId: taskTable.designId,
					count: sql`count(*)::int`.as("open_task_count"),
					first:
						sql`(array_agg(jsonb_build_object('id', ${taskTable.id}, 'text', ${taskTable.text}, 'who', ${taskTable.who}) order by ${taskTable.position}, ${taskTable.id}))[1]`.as(
							"first_open_task",
						),
				})
				.from(taskTable)
				.where(isNull(taskTable.doneAt))
				.groupBy(taskTable.designId)
				.as("open_task")

			return db
				.select({
					...getColumns(designTable),
					pictureUpdatedAt: designPictureTable.updatedAt,
					openTaskCount: sql`coalesce(${openTasks.count}, 0)`,
					firstOpenTask: openTasks.first,
				})
				.from(designTable)
				.leftJoin(designPictureTable, eq(designPictureTable.designId, designTable.id))
				.leftJoin(openTasks, eq(openTasks.designId, designTable.id))
		}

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
