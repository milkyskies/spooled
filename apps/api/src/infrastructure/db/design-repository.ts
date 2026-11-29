import { asc, eq, sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Layer, Option } from "effect"
import { Design } from "../../domain/models/design"
import type { Slug } from "../../domain/models/values"
import {
	type DesignPatch,
	DesignRepository,
	type NewDesign,
} from "../../domain/repositories/design-repository"
import { rowReaders } from "./query"
import { designTable } from "./schema"

const designs = rowReaders(Design)

export const DesignRepositoryLive = Layer.effect(
	DesignRepository,
	Effect.gen(function* () {
		const db = yield* makeWithDefaults()

		const findAll = () => designs.many(db.select().from(designTable).orderBy(asc(designTable.slug)))

		const findBySlug = (slug: Slug) =>
			designs.first(db.select().from(designTable).where(eq(designTable.slug, slug)))

		const insert = (design: NewDesign) =>
			designs.first(
				db
					.insert(designTable)
					.values({ ...design, notes: Option.getOrNull(design.notes) })
					.onConflictDoNothing({ target: designTable.slug })
					.returning(),
			)

		// Drizzle leaves a column untouched when its value is undefined.
		const update = (slug: Slug, patch: DesignPatch) =>
			designs.first(
				db
					.update(designTable)
					.set({
						name: patch.name,
						status: patch.status,
						notes: patch.notes && Option.getOrNull(patch.notes),
						updatedAt: sql`now()`,
					})
					.where(eq(designTable.slug, slug))
					.returning(),
			)

		return DesignRepository.of({ findAll, findBySlug, insert, update })
	}),
)
