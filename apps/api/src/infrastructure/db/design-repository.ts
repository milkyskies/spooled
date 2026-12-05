import { and, asc, eq, getColumns, inArray, isNull, ne, or, sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Layer, Option } from "effect"
import { Design } from "../../domain/models/design"
import { DuplicateDesignSlug } from "../../domain/models/duplicate-design-slug"
import type { Slug } from "../../domain/models/values"
import {
	type DesignPatch,
	DesignRepository,
	type NewDesign,
} from "../../domain/repositories/design-repository"
import { rowReaders, wrapDbError } from "./query"
import {
	agentWriteTable,
	designPictureTable,
	designSlugAliasTable,
	designTable,
	taskTable,
} from "./schema"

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
				// A waiting task cannot be done yet, so it is neither counted nor the design's next step.
				.where(and(isNull(taskTable.doneAt), isNull(taskTable.waitingFor)))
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
			designs.first(
				selectDesigns().where(
					or(
						eq(designTable.slug, slug),
						inArray(
							designTable.id,
							db
								.select({ id: designSlugAliasTable.designId })
								.from(designSlugAliasTable)
								.where(eq(designSlugAliasTable.slug, slug)),
						),
					),
				),
			)

		// A slug that another design retired stays with it, so a link or a report that still uses the old slug never lands on a new design.
		const insert = (design: NewDesign) =>
			Effect.gen(function* () {
				const retired = yield* wrapDbError(
					db
						.select({ id: designSlugAliasTable.designId })
						.from(designSlugAliasTable)
						.where(eq(designSlugAliasTable.slug, design.slug)),
				)

				if (retired.length > 0) return Option.none<Design>()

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

				if (inserted.length === 0) return Option.none()

				return yield* findBySlug(design.slug)
			})

		// A slug never means two designs, so a design cannot take one that another holds or retired. Taking back its own old slug ends that alias.
		const moveSlug = (design: Design, slug: Slug) =>
			Effect.gen(function* () {
				const taken = yield* wrapDbError(
					db
						.select({ id: designTable.id })
						.from(designTable)
						.where(and(eq(designTable.slug, slug), ne(designTable.id, design.id))),
				)

				const retired = yield* wrapDbError(
					db
						.select({ id: designSlugAliasTable.designId })
						.from(designSlugAliasTable)
						.where(
							and(
								eq(designSlugAliasTable.slug, slug),
								ne(designSlugAliasTable.designId, design.id),
							),
						),
				)

				if (taken.length > 0 || retired.length > 0) return yield* new DuplicateDesignSlug({ slug })

				const earlier = yield* wrapDbError(
					db
						.select({ slug: designSlugAliasTable.slug })
						.from(designSlugAliasTable)
						.where(eq(designSlugAliasTable.designId, design.id)),
				)

				yield* wrapDbError(
					db.update(designTable).set({ slug }).where(eq(designTable.id, design.id)),
				)
				yield* wrapDbError(
					db.delete(designSlugAliasTable).where(eq(designSlugAliasTable.slug, slug)),
				)
				yield* wrapDbError(
					db
						.insert(designSlugAliasTable)
						.values({ slug: design.slug, designId: design.id })
						.onConflictDoUpdate({
							target: designSlugAliasTable.slug,
							set: { designId: design.id, updatedAt: sql`now()` },
						}),
				)
				// The log names a design by its slug, so the writes to the design stay under it, including any that an earlier name left behind.
				yield* wrapDbError(
					db
						.update(agentWriteTable)
						.set({ subjectRef: slug })
						.where(
							and(
								eq(agentWriteTable.subjectKind, "design"),
								inArray(agentWriteTable.subjectRef, [
									design.slug,
									...earlier.map((alias) => alias.slug),
								]),
							),
						),
				)
			})

		// Drizzle leaves a column untouched when its value is undefined.
		const update = (slug: Slug, patch: DesignPatch) =>
			Effect.gen(function* () {
				const found = yield* findBySlug(slug)

				if (Option.isNone(found)) return Option.none()

				const design = found.value

				if (patch.slug !== undefined && patch.slug !== design.slug) {
					yield* moveSlug(design, patch.slug)
				}

				yield* wrapDbError(
					db
						.update(designTable)
						.set({
							name: patch.name,
							status: patch.status,
							notes: patch.notes && Option.getOrNull(patch.notes),
							updatedAt: sql`now()`,
						})
						.where(eq(designTable.id, design.id)),
				)

				return yield* findBySlug(patch.slug ?? design.slug)
			})

		return DesignRepository.of({ findAll, findBySlug, insert, update })
	}),
)
